FROM golang:1.26-alpine AS build

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/hookpilot-worker ./cmd

FROM alpine:3.22
RUN apk --no-cache add ca-certificates \
    && addgroup -S -g 10001 worker \
    && adduser -S -D -H -u 10001 -G worker worker
COPY --from=build --chown=worker:worker /out/hookpilot-worker /usr/local/bin/hookpilot-worker
USER worker
ENTRYPOINT ["/usr/local/bin/hookpilot-worker"]
