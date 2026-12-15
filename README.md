# PicGo-Core Docker

无桌面 Linux HTTP 图片上传网关，内置 PicGo-Core 3.3.4 和 picgo-plugin-s3 1.5.2，面向 MinIO / RustFS 等兼容 S3 的对象存储。镜像支持 linux/amd64、linux/arm64，默认使用非 root 用户 node（UID 1000）。

## 部署

```sh
git clone https://github.com/w101723/PicGo-Core-Docker.git
cd PicGo-Core-Docker
umask 077
cp .env.example .env
# 编辑 .env，填入 API token（openssl rand -hex 32）、S3 地址和凭证
chmod 600 .env
docker compose pull
docker compose up -d
```

首次启动使用 Docker 命名卷保存配置及已预装的插件。不要直接用空宿主机目录覆盖 /home/node/.picgo，否则会遮盖镜像中的插件。备份时请保护配置中的 S3 凭证。镜像更新不会自动覆盖已存在的命名卷中的插件，如需升级插件，可手工执行 `docker compose exec picgo picgo update s3`，先备份。

若 GHCR 包尚未公开，请由仓库所有者在包设置中调整可见性，或使用具备只读包权限的令牌登录 GHCR 后拉取。

## S3 环境变量配置

先创建 S3 桶和专用 Access Key / Secret Key。编辑宿主机 .env 文件，不必进入容器：

```dotenv
PICGO_SERVER_SECRET=replace-with-random-token
S3_ENDPOINT=http://192.168.1.100:9000
S3_ACCESS_KEY=replace-with-access-key
S3_SECRET_KEY=replace-with-secret-key
S3_BUCKET=images
S3_PUBLIC_BASE_URL=https://img.example.com
```

可选参数（默认值见 .env.example）：

| 变量 | 含义 |
| --- | --- |
| S3_REGION | 默认 us-east-1 |
| S3_CONFIG_NAME | 命名配置，默认 default |
| S3_PATH_STYLE | 默认 true，适用于 MinIO/RustFS |
| S3_REJECT_UNAUTHORIZED | 默认 true；私有 CA 请考虑 NODE_EXTRA_CA_CERTS |
| S3_ACL | 默认 private；按后端兼容性配置 |
| S3_UPLOAD_PATH | 默认 `{year}/{month}/{sha256}.{extName}` |
| S3_PUBLIC_BASE_URL | 自定义回显域名，如 https://img.example.com |
| S3_OUTPUT_URL_PATTERN | 完整 URL 模板，优先于 BASE_URL |
| S3_PROXY | 可选 HTTP 代理 |

环境变量在容器启动时通过 PicGo-Core SDK 更新指定名称的 aws-s3 配置并设置为默认图床。其他已存在配置保留；同名配置以环境变量为准。修改 .env 后执行：

```sh
docker compose up -d --force-recreate
```

S3_PUBLIC_BASE_URL 自动拼接 /{path}；Path Style 下插件 v1.5.2 的 {path} 本身包含桶名称。例如返回 https://img.example.com/images/2026/12/test.png。若需要自定义子路径或完整模板，设置 S3_OUTPUT_URL_PATTERN（如 `https://img.example.com/gallery/{path}`）。两个参数均为空则返回 S3 原始 URL。自定义域名需另行配置 DNS 和反代；私有桶需读取鉴权，返回 URL 不是预签名地址。RustFS 的 ACL 兼容性依版本而定，先做实际上传测试。

默认 env 模式要求 S3_ENDPOINT、S3_ACCESS_KEY、S3_SECRET_KEY、S3_BUCKET 和 PICGO_SERVER_SECRET；缺失时启动失败，避免误用默认云图床。已有配置且不想从环境变量覆盖时设置 PICGO_S3_MODE=manual，API token 仍必填。环境变量可通过 Docker inspect 查看，同时凭证会保存至命名卷中的 config.json；请保护 .env、Docker 管理权限和备份。建议仅对可信局域网客户端开放。

若 S3 和 PicGo 不在同一 Docker 网络，应使用容器可达的 LAN 地址，不能使用 127.0.0.1 或未解析的容器名称。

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
