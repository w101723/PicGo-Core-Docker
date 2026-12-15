FROM node:22-bookworm-slim
ARG PICGO_VERSION=3.3.4
ARG S3_PLUGIN_VERSION=1.5.2
LABEL org.opencontainers.image.source="https://github.com/w101723/PicGo-Core-Docker"
LABEL org.opencontainers.image.description="Headless PicGo-Core HTTP upload gateway with S3 plugin"
RUN npm install -g "picgo@${PICGO_VERSION}" && npm cache clean --force
ENV HOME=/home/node
WORKDIR /home/node
USER node
RUN picgo add "s3@${S3_PLUGIN_VERSION}" \
    && node -e 'const p=require("/home/node/.picgo/node_modules/picgo-plugin-s3/package.json"); if(p.version!==process.argv[1]) process.exit(1)' "${S3_PLUGIN_VERSION}" \
    && npm cache clean --force
COPY picgo-configure.cjs /usr/local/bin/picgo-configure.cjs
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/picgo-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/picgo-entrypoint.sh"]
EXPOSE 36677
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:36677/heartbeat',{method:'POST'}).then(async r=>{if(!r.ok||!(await r.json()).success)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["picgo", "server", "--host", "0.0.0.0", "--port", "36677"]
