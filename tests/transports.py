"""Measure live receiver telemetry over USB, or summarize a saved serial log."""
import argparse
import math
import statistics
import time
from itertools import groupby


def summarize(lines):
    def records():
        for line in lines:
            if line.startswith(("TV V2 ", "TV WS ")):
                _, mode, *pairs = line.split()
                yield mode, {k: int(v) for k, v in (p.split("=") for p in pairs)}

    for mode, group in groupby(records(), lambda r: r[0]):
        # Drop the first report after a switch, which includes startup/transition time.
        samples = [r for _, r in group][1:]
        if not samples:
            continue
        seconds = sum(r['ms'] for r in samples) / 1000
        rtts = sorted(r['rtt'] for r in samples if r['rtt'] >= 0)
        if not seconds:
            continue
        rate = sum(r['packets'] for r in samples) / seconds
        fps = sum(r['frames'] for r in samples) / seconds
        echo = (f"RTT median={statistics.median(rtts):g} p95={rtts[math.ceil(.95*len(rtts))-1]} ms"
                if rtts else "no echoes")
        print(f"{mode} {seconds:.1f}s {rate:.2f} Hz {fps:.2f} FPS {echo} "
              f"missing={len(samples)-len(rtts)} maxGap={max(r['gap'] for r in samples)} ms "
              f"medianHeap={statistics.median(r['heap'] for r in samples):g} "
              f"score={samples[-1]['score']}")


def measure(port, seconds):
    import serial
    with serial.Serial(port, 115200, timeout=.25) as dev:
        try:
            for cmd, mode in [(b'v', 'V2'), (b'w', 'WS'), (b'v', 'V2')]:
                dev.write(cmd)
                start = time.monotonic()
                first = None
                while True:
                    line = dev.readline().decode(errors='replace').strip()
                    now = time.monotonic()
                    if line.startswith('TV ' + mode + ' '):
                        first = first or now
                        print(line, flush=True)
                        yield line
                    if first and now - first >= seconds:
                        break
                    if not first and now - start > 20:
                        raise SystemExit(f"No {mode} telemetry. Launch the game first.")
        finally:
            dev.write(b'v')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--port')
    source.add_argument('--log', type=argparse.FileType('r'))
    parser.add_argument('--seconds', default=47, type=int)
    args = parser.parse_args()
    summarize(args.log or measure(args.port, args.seconds))
