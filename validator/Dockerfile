# KoSIT-Prüfdienst für ausgehende E-Rechnungen (XRechnung/ZUGFeRD), eigener Railway-Service.
#
# Läuft im Daemon-Modus des offiziellen KoSIT-Validators: POST / mit dem XML im Body,
# Antwort = Prüfbericht (HTTP 200 = annehmbar, 406 = nicht annehmbar). Es wird NICHTS
# gespeichert: kein Ausgabeverzeichnis, keine Logs mit Inhalten, keine Web-Oberfläche (-G).
# Nur über das private Railway-Netz erreichbar machen (keine öffentliche Domain), der Hub
# reicht die Prüfung durch.
#
# Versionen geprüft am 29.11.2026 (lokal getestet: XRechnung CII, XRechnung UBL und ZUGFeRD
# EN 16931 aus iou.fm → alle „ACCEPTABLE“):
#   Validator      v1.6.3      https://github.com/itplr-kosit/validator/releases
#   Konfiguration  v2026-08-31 https://github.com/itplr-kosit/validator-configuration-xrechnung/releases
#                  (XRechnung 3.0.2, CEN-Schematron 1.3.16)
FROM eclipse-temurin:21-jre
ARG VALIDATOR_VERSION=1.6.3
ARG XR_CONFIG_TAG=v2026-08-31
ARG XR_CONFIG_ZIP=xrechnung-3.0.2-validator-configuration-2026-08-31.zip
WORKDIR /opt/kosit
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip && rm -rf /var/lib/apt/lists/* \
 && curl -fsSL -o validator.zip "https://github.com/itplr-kosit/validator/releases/download/v${VALIDATOR_VERSION}/validator-${VALIDATOR_VERSION}.zip" \
 && unzip -q validator.zip -d validator && rm validator.zip \
 && curl -fsSL -o config.zip "https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/download/${XR_CONFIG_TAG}/${XR_CONFIG_ZIP}" \
 && unzip -q config.zip -d config && rm config.zip \
 && ln -s "validator-${VALIDATOR_VERSION}.jar" validator/validator.jar
USER 1000
EXPOSE 8080
# Ab v1.6 ist das Jar kein „standalone“-Jar mehr: Bibliotheken liegen in validator/libs.
# -D = Daemon, -G = ohne Web-Oberfläche, kein -o (nichts wird gespeichert)
CMD ["sh", "-c", "java -Xmx512m -cp \"validator/validator.jar:validator/libs/*\" de.kosit.validationtool.cmd.CommandLineApplication -s config/scenarios.xml -r config -D -G -H 0.0.0.0 -P ${PORT:-8080}"]
