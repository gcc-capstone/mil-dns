FROM golang:1.25 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /fdns-server ./cmd/server

FROM alpine:3.22
COPY --from=build /fdns-server /fdns-server
EXPOSE 8080
ENTRYPOINT ["/fdns-server"]
