# n8n with the LendLoop workflows, for hosting. Locally, use docker-compose.yml instead.
FROM n8nio/n8n:2.50.20@sha256:3c9a1d50887db9e6b4ba90cc68528c92ec0bf13527be0ad9ef3220434e456899
USER root
COPY --chmod=755 setup.sh start.sh /lendloop/
COPY workflows /lendloop/workflows
USER node
# Runs contain names and addresses. Successful ones are deleted after about an hour, failed ones after a week.
ENV N8N_DIAGNOSTICS_ENABLED=false N8N_PERSONALIZATION_ENABLED=false N8N_PUBLIC_API_DISABLED=true \
    N8N_USER_FOLDER=/home/node N8N_PROXY_HOPS=1 GENERIC_TIMEZONE=UTC TZ=UTC \
    EXECUTIONS_DATA_SAVE_ON_SUCCESS=none EXECUTIONS_DATA_SAVE_ON_ERROR=all EXECUTIONS_DATA_PRUNE=true EXECUTIONS_DATA_MAX_AGE=168
ENTRYPOINT ["tini", "--", "/lendloop/start.sh"]
