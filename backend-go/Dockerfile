# 直接使用宿主机编译的二进制
FROM alpine:latest

RUN apk --no-cache add ca-certificates tzdata

WORKDIR /app

# 从宿主机复制静态编译的二进制文件
COPY ./server-static /app/server

# 验证文件是否存在并可执行
RUN ls -lh /app/server && chmod +x /app/server

EXPOSE 8000

CMD ["/app/server"]
