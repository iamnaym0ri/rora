#!/usr/bin/env python3
"""Dependency-free DNS probe for the Rora private data plane.

Every DNS assertion this program makes has to be checkable on a stock host — the
data host has no `dig`, and adding a resolver package to prove a resolver works
would be circular. This speaks enough of RFC 1035 to ask one question and read
the rcode and answer back, over UDP or TCP, against an explicit server. That is
all the phase needs, and it means the proofs are reproducible anywhere Python is.

    dnsprobe.py <server> <name> [--type A|AAAA|SOA|NS] [--tcp] [--timeout S]

Exit code 0 on NOERROR with at least one answer, 1 otherwise. The rcode is always
printed, because "REFUSED" and "NXDOMAIN" are the interesting answers here, not
errors to be swallowed.
"""
import argparse, random, socket, struct, sys

RCODES = {0: "NOERROR", 1: "FORMERR", 2: "SERVFAIL", 3: "NXDOMAIN",
          4: "NOTIMP", 5: "REFUSED"}
TYPES = {"A": 1, "NS": 2, "CNAME": 5, "SOA": 6, "AAAA": 28}
RTYPE = {v: k for k, v in TYPES.items()}


def encode_name(name):
    out = b""
    for label in name.rstrip(".").split("."):
        out += bytes([len(label)]) + label.encode("ascii")
    return out + b"\x00"


def read_name(buf, off):
    """Walk a name, following compression pointers, and return (name, next_off)."""
    labels, jumped, first_end = [], False, None
    while True:
        ln = buf[off]
        if ln & 0xC0 == 0xC0:                      # pointer
            ptr = struct.unpack("!H", buf[off:off + 2])[0] & 0x3FFF
            if not jumped:
                first_end = off + 2
            off, jumped = ptr, True
            continue
        off += 1
        if ln == 0:
            break
        labels.append(buf[off:off + ln].decode("ascii", "replace"))
        off += ln
    return ".".join(labels), (first_end if jumped else off)


def query(server, name, qtype="A", tcp=False, timeout=5.0, port=53):
    qid = random.randint(0, 0xFFFF)
    header = struct.pack("!HHHHHH", qid, 0x0100, 1, 0, 0, 0)   # RD=1; server may ignore
    payload = header + encode_name(name) + struct.pack("!HH", TYPES[qtype], 1)

    if tcp:
        s = socket.create_connection((server, port), timeout=timeout)
        try:
            s.sendall(struct.pack("!H", len(payload)) + payload)
            head = s.recv(2)
            if len(head) < 2:
                raise TimeoutError("short TCP DNS response")
            need = struct.unpack("!H", head)[0]
            buf = b""
            while len(buf) < need:
                chunk = s.recv(need - len(buf))
                if not chunk:
                    break
                buf += chunk
        finally:
            s.close()
    else:
        s = socket.socket(socket.AF_INET6 if ":" in server else socket.AF_INET,
                          socket.SOCK_DGRAM)
        s.settimeout(timeout)
        try:
            s.sendto(payload, (server, port))
            buf, _ = s.recvfrom(4096)
        finally:
            s.close()

    rid, flags, qd, an, ns, ar = struct.unpack("!HHHHHH", buf[:12])
    if rid != qid:
        raise ValueError("response id mismatch")
    rcode = flags & 0xF
    off = 12
    for _ in range(qd):                                        # skip question
        _, off = read_name(buf, off)
        off += 4
    answers = []
    for _ in range(an):
        _, off = read_name(buf, off)
        rtype, _cls, _ttl, rdlen = struct.unpack("!HHIH", buf[off:off + 10])
        off += 10
        rdata = buf[off:off + rdlen]
        if rtype == 1 and rdlen == 4:
            answers.append(("A", socket.inet_ntoa(rdata)))
        elif rtype == 28 and rdlen == 16:
            answers.append(("AAAA", socket.inet_ntop(socket.AF_INET6, rdata)))
        else:
            nm, _ = read_name(buf, off) if rtype in (2, 5, 6) else ("", 0)
            answers.append((RTYPE.get(rtype, str(rtype)), nm or rdata.hex()))
        off += rdlen
    return RCODES.get(rcode, str(rcode)), answers


def main():
    p = argparse.ArgumentParser()
    p.add_argument("server"); p.add_argument("name")
    p.add_argument("--type", default="A", choices=sorted(TYPES))
    p.add_argument("--tcp", action="store_true")
    p.add_argument("--timeout", type=float, default=5.0)
    p.add_argument("--port", type=int, default=53)
    p.add_argument("--quiet", action="store_true")
    a = p.parse_args()
    try:
        rcode, answers = query(a.server, a.name, a.type, a.tcp, a.timeout, a.port)
    except Exception as e:
        print(f"ERROR {type(e).__name__}: {e}")
        return 1
    if not a.quiet:
        proto = "tcp" if a.tcp else "udp"
        print(f"{a.server}/{proto} {a.name} {a.type} -> {rcode} "
              f"{answers if answers else '(no answer)'}")
    return 0 if (rcode == "NOERROR" and answers) else 1


if __name__ == "__main__":
    sys.exit(main())
