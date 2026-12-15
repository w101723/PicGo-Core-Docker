# PicGo-Core Docker

无桌面 Linux HTTP 图片上传网关，内置 PicGo-Core 3.3.4 和 picgo-plugin-s3 1.5.2，面向 MinIO / RustFS 等兼容 S3 的对象存储。镜像支持 linux/amd64、linux/arm64，默认使用非 root 用户 node（UID 1000）。

## 部署

```sh
git clone https://github.com/w101723/PicGo-Core-Docker.git
cd PicGo-Core-Docker
umask 077
printf 'PICGO_SERVER_SECRET=%s\n' "$(openssl rand -hex 32)" > .env
docker compose pull
docker compose up -d
```

首次启动使用 Docker 命名卷保存配置及已预装的插件。不要直接用空宿主机目录覆盖 /home/node/.picgo，否则会遮盖镜像中的插件。备份时请保护配置中的 S3 凭证。镜像更新不会自动覆盖已存在的命名卷中的插件，如需升级插件，可手工执行 `docker compose exec picgo picgo update s3`，先备份。

若 GHCR 包尚未公开，请由仓库所有者在包设置中调整可见性，或使用具备只读包权限的令牌登录 GHCR 后拉取。

## S3 配置

先在已有 MinIO/RustFS 中创建 images 桶和专用 Access Key / Secret Key，限制权限至实际业务桶。

```sh
docker compose exec picgo picgo set uploader aws-s3 rustfs
docker compose exec picgo picgo use uploader aws-s3 rustfs
docker compose restart picgo
```

配置建议：

| 参数 | 示例 |
| --- | --- |
| accessKeyID | 专用 S3 access key |
| secretAccessKey | 专用 S3 secret key |
| bucketName | images |
| endpoint | http://192.168.1.10:9000 |
| region | us-east-1（按实际 S3 配置） |
| pathStyleAccess | true |
| rejectUnauthorized | true |
| acl | private（以实际 S3 实现支持为准） |
| uploadPath | `{year}/{month}/{sha256}.{extName}` |
| outputURLPattern | `https://img.example.com/{path}` |

若 S3 和 PicGo 不在同一 Docker 网络，应使用容器可达的 LAN 地址，不能使用 127.0.0.1 或未解析的容器名称。自签名证书建议通过 NODE_EXTRA_CA_CERTS 配置受信 CA。RustFS 的 ACL 兼容性依版本而定，先做实际上传测试。

S3 插件 npm 名为 picgo-plugin-s3，实际 uploader ID 为 aws-s3。上面创建名为 rustfs 的配置，MinIO 可类似创建名为 minio 的配置。启用 Path Style 时，v1.5.2 源码的 {path} 已经包含桶名称，因此不要再额外拼接 {bucket}，否则会产生重复路径。自定义域名仅改变返回 URL，需自行配置 DNS 与反代。

私有桶返回的 URL 不是预签名 URL；应使用独立鉴权读取网关，或按业务需求设置受限的读取策略。不要将整个存储服务公开。默认图床可能为 PicGo Cloud，完成 S3 配置之前不要发送私密图片。

## 调用

```sh
curl -X POST http://127.0.0.1:36677/heartbeat
curl -X POST http://127.0.0.1:36677/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "files=@./test.png"
```

将 127.0.0.1 替换为服务器局域网 IP。不同客户端传输文件使用 multipart，JSON 路径指向服务器本身。仅供可信客户端使用：原生 PicGo API 还支持读取容器内文件路径，因此不要把此 API 提供给不可信用户；使用防火墙和 HTTPS 反代限制访问。不要提交 .env 或真实配置。

## 本地构建

```sh
docker build -t picgo-core-docker:local .
```

## CI/CD

main 每次推送或手工触发时，GitHub Actions 先构建并在 amd64 上测试 heartbeat 和未授权上传拒绝，再构建并推送 amd64/arm64 镜像至 GHCR：`ghcr.io/w101723/picgo-core-docker:latest`，另有提交 SHA 标签。使用 GitHub Actions 自带 GITHUB_TOKEN，无需配置 Docker Hub 密钥。

上游：[PicGo-Core](https://github.com/PicGo/PicGo-Core) · [picgo-plugin-s3](https://github.com/wayjam/picgo-plugin-s3)。
