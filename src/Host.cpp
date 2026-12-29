#include "Host.h"

#include <Arduino.h>
#include <esp_http_server.h>
#include <lwip/sockets.h>

#include <atomic>

#include "Controller.h"

extern const char html[] asm("_binary_web_receiver_html_start");
extern const char js[] asm("_binary_web_game_js_start");
extern const char css[] asm("_binary_web_style_css_start");

extern const char audioJS[] asm("_binary_web_audio_js_start");
extern const char clipsJS[] asm("_binary_web_clips_js_start");
extern const char airJS[] asm("_binary_web_air_js_start");
extern const char reefJS[] asm("_binary_web_reef_js_start");
extern const char gardenJS[] asm("_binary_web_garden_js_start");
extern const char buildJS[] asm("_binary_web_build_js_start");
extern const char moonJS[] asm("_binary_web_moon_js_start");
extern const char cakeJS[] asm("_binary_web_cake_js_start");
extern const char marbleJS[] asm("_binary_web_marble_js_start");
extern const char sky3dJS[] asm("_binary_web_sky3d_js_start");

namespace {
httpd_handle_t server;
std::atomic<int> client{-1};
std::atomic<bool> queued{false};
portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
Pad latest{}, latest2{};
uint32_t frames = 0, downloads = 0;

esp_err_t asset(httpd_req_t *req) {
  const char *body = (const char *)req->user_ctx;
  httpd_resp_set_hdr(req, "Cache-Control", "no-store");
  if (body) {
    if (body == html) downloads++;
    sockaddr_in6 addr{};
    socklen_t len = sizeof addr;
    char peer[INET6_ADDRSTRLEN] = "?";
    if (!getpeername(httpd_req_to_sockfd(req), (sockaddr *)&addr, &len)) {
      if (addr.sin6_family == AF_INET6)
        inet_ntop(AF_INET6, &addr.sin6_addr, peer, sizeof peer);
      else
        inet_ntop(AF_INET, &((sockaddr_in *)&addr)->sin_addr, peer, sizeof peer);
    }
    Serial.printf("GET %.*s from %s\n", (int)strcspn(req->uri, "?"), req->uri, peer);
    httpd_resp_set_type(req, body == html ? "text/html"
                             : body == css ? "text/css"
                                           : "application/javascript");
    return httpd_resp_sendstr(req, body);
  }
  char info[224];
  snprintf(
      info, sizeof info,
      R"({"ms":%u,"heap":%u,"min":%u,"largest":%u,"downloads":%u,"frames":%u,"ws":%d,"stars":%d})",
      millis(), ESP.getFreeHeap(), ESP.getMinFreeHeap(), ESP.getMaxAllocHeap(), downloads, frames,
      hasController(), stars());
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_sendstr(req, info);
}

esp_err_t controller(httpd_req_t *req) {
  int fd = httpd_req_to_sockfd(req);
  if (req->method == HTTP_GET) {
    // ESP-IDF handles close frames internally. Clear the slot on teardown
    // even when we are no longer publishing over WebSocket.
    req->sess_ctx = reinterpret_cast<void *>(static_cast<intptr_t>(fd));
    req->free_ctx = [](void *ctx) {
      int closed = static_cast<int>(reinterpret_cast<intptr_t>(ctx));
      client.compare_exchange_strong(closed, -1);
    };
    int old = client.exchange(fd);
    if (old >= 0 && old != fd && httpd_ws_get_fd_info(server, old) == HTTPD_WS_CLIENT_WEBSOCKET)
      httpd_sess_trigger_close(server, old);
    Serial.println("WS controller");
    return ESP_OK;
  }
  uint8_t data[96] = {};
  httpd_ws_frame_t frame{};
  frame.payload = data;
  if (fd != client || httpd_ws_recv_frame(req, &frame, sizeof(data) - 1) != ESP_OK ||
      frame.type != HTTPD_WS_TYPE_TEXT)
    return ESP_FAIL;
  char *s = (char *)data;
  if (!strncmp(s, "ping:", 5)) return httpd_ws_send_frame(req, &frame);
  feedback(s, false);
  return ESP_OK;
}

void push(void *) {
  int fd = client.load();
  if (fd >= 0 && httpd_ws_get_fd_info(server, fd) == HTTPD_WS_CLIENT_WEBSOCKET) {
    portENTER_CRITICAL(&mux);
    Pad p = latest, p2 = latest2;
    portEXIT_CRITICAL(&mux);
    ControllerFrame str;
    httpd_ws_frame_t f{};
    f.type = HTTPD_WS_TYPE_TEXT;
    f.payload = (uint8_t *)str;
    f.len = encodeController(str, p, p2, true);
    if (httpd_ws_send_frame_async(server, fd, &f) == ESP_OK)
      frames++;
    else {
      client = -1;
      httpd_sess_trigger_close(server, fd);
    }
  } else
    client = -1;
  queued = false;
}
}  // namespace

bool hasController() { return client.load() >= 0; }

bool startHost() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.max_uri_handlers = 16;
  config.lru_purge_enable = true;
  config.send_wait_timeout = 1;
  config.recv_wait_timeout = 2;
  if (httpd_start(&server, &config) != ESP_OK) return false;
  auto route = [](const char *path, const char *body, bool ws = false) {
    httpd_uri_t u{};
    u.uri = path;
    u.method = HTTP_GET;
    u.handler = ws ? controller : asset;
    u.user_ctx = (void *)body;
    u.is_websocket = ws;
    return httpd_register_uri_handler(server, &u) == ESP_OK;
  };
  return route("/receiver.html", html) && route("/game.js", js) && route("/style.css", css) &&
         route("/audio.js", audioJS) && route("/clips.js", clipsJS) &&
         route("/air.js", airJS) &&
         route("/reef.js", reefJS) &&
         route("/garden.js", gardenJS) &&
         route("/build.js", buildJS) &&
         route("/moon.js", moonJS) &&
         route("/cake.js", cakeJS) &&
         route("/sky3d.js", sky3dJS) && route("/marble.js", marbleJS) &&
         route("/health", nullptr) && route("/debug", nullptr) &&
         route("/controller", nullptr, true);
}

void publishPads(const Pad &pad, const Pad &pad2) {
  if (client < 0) return;
  portENTER_CRITICAL(&mux);
  latest = pad;
  latest2 = pad2;
  portEXIT_CRITICAL(&mux);
  if (!queued.exchange(true) && httpd_queue_work(server, push, nullptr) != ESP_OK) queued = false;
}
