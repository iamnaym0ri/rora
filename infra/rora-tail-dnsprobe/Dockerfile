# Rora Tailnet split-DNS probe — same module graph, same base, same runtime as the
# real bridge, so what it measures is what the bridge would experience.
#
# The build and runtime bases currently use version-scoped tags. Binding both
# bases to reviewed immutable digests remains a supply-chain hardening follow-up.
FROM golang:1.24-alpine AS build

WORKDIR /src

# Dependencies first, so a source-only change does not re-resolve the module
# graph. `go mod download` is the only network step in the build.
COPY go.mod go.sum ./
RUN go mod download

COPY main.go ./

# Static, stripped, reproducible-ish. CGO off so the result runs on a distroless
# base with no libc at all.
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-w -s" -o /out/rora-tail-dnsprobe ./

# No shell, no package manager, no busybox. If this container is ever reached,
# there is nothing in it to run.
FROM gcr.io/distroless/static-debian12:nonroot

COPY --from=build /out/rora-tail-dnsprobe /usr/local/bin/rora-tail-dnsprobe

USER nonroot:nonroot
ENTRYPOINT ["/usr/local/bin/rora-tail-dnsprobe"]
