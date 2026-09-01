; Rora private zone: data.rorasocial.com
;
; The address below is the Rora data host's Tailscale IPv4. It is a 100.64.0.0/10
; CGNAT address that is only routable inside the Rora tailnet, which is what makes
; publishing it here safe and publishing it in public DNS unacceptable.
;
; No AAAA record. The IPv6 path (fd7a:115c:a1e0::df32:d703) exists on the host but
; is not exercised by any Rora client, and §8 of the phase brief permits AAAA only
; if the IPv6 path is explicitly tested. Absent AAAA yields NODATA, and every
; client falls through to A.
;
; TTL is short on purpose: this name has one consumer path and a low TTL keeps a
; rollback fast.

$ORIGIN data.rorasocial.com.
$TTL 60

@   IN  SOA ns.data.rorasocial.com. hostmaster.data.rorasocial.com. (
            2026083101  ; serial
            7200        ; refresh
            3600        ; retry
            1209600     ; expire
            60          ; negative TTL
            )

@   IN  NS  ns.data.rorasocial.com.

@   IN  A   100.101.215.2
ns  IN  A   100.101.215.2
