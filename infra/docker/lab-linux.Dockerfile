# syntax=docker/dockerfile:1
# Machine des labs Linux sur machine réelle (runtime « container », docs/01 §9).
# Lancée par l'API dans un pod isolé (gVisor ou Kata), réseau fermé, durée de vie limitée.
# Les labs la mettent en panne au démarrage (labs.fault_scenarios) : l'image reste neutre.
FROM debian:12-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends procps iproute2 psmisc lsof less vim-tiny nano file curl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 # Comptes utilisés par les scénarios : un service applicatif et un utilisateur ordinaire.
 && useradd --system --no-create-home --shell /usr/sbin/nologin appweb \
 && useradd --create-home --shell /bin/bash stagiaire
ENV TERM=xterm LANG=C.UTF-8
WORKDIR /root
CMD ["sleep", "infinity"]
