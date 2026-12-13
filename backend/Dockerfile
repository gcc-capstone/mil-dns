FROM golang:1.25 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /fdns-server ./cmd/server \
 && CGO_ENABLED=0 go build -o /fdns-dns ./cmd/dns

FROM alpine:3.22
COPY --from=build /fdns-server /fdns-dns /
EXPOSE 8080 1053/udp 1053/tcp
# The web backend is the default; docker-compose.yml runs /fdns-dns from the
# same image for the DNS server.
ENTRYPOINT ["/fdns-server"]
