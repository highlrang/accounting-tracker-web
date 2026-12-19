FROM nginx:alpine
ARG APP_VERSION
LABEL org.opencontainers.image.revision="${APP_VERSION}"
ENV NGINX_ENVSUBST_FILTER="^API_UPSTREAM$"
COPY --chmod=755 docker/15-check-upstream.sh /docker-entrypoint.d/
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY dist/ /usr/share/nginx/html/
EXPOSE 80
