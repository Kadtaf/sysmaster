{{- define "sysmaster.fullname" -}}
{{- printf "%s" .Release.Name | trunc 50 | trimSuffix "-" -}}
{{- end -}}

{{- define "sysmaster.tag" -}}
{{- .Values.image.tag | default .Chart.AppVersion -}}
{{- end -}}

{{- define "sysmaster.labels" -}}
app.kubernetes.io/name: sysmaster
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ include "sysmaster.tag" . | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end -}}

{{- define "sysmaster.selector" -}}
app.kubernetes.io/name: sysmaster
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end -}}

{{/* Conteneur non root, système de fichiers en lecture seule, aucune capacité. */}}
{{- define "sysmaster.containerSecurity" -}}
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities: { drop: [ALL] }
  seccompProfile: { type: RuntimeDefault }
{{- end -}}

{{- define "sysmaster.apiEnv" -}}
- name: NODE_ENV
  value: production
- name: APP_VERSION
  value: {{ include "sysmaster.tag" . | quote }}
- name: DATABASE_URL
  valueFrom: { secretKeyRef: { name: {{ .Values.existingSecret }}, key: DATABASE_URL } }
{{- end -}}

{{/*
Traces OpenTelemetry (facultatives) : rien n'est ajouté tant que tracing.otlpEndpoint est vide.
Appel : include "sysmaster.tracingEnv" (dict "root" . "service" "sysmaster-api")
*/}}
{{- define "sysmaster.tracingEnv" -}}
{{- with .root.Values.tracing }}
{{- if .otlpEndpoint }}
- { name: OTEL_EXPORTER_OTLP_ENDPOINT, value: {{ .otlpEndpoint | quote }} }
- { name: OTEL_SERVICE_NAME, value: {{ $.service | quote }} }
- { name: OTEL_TRACES_SAMPLER, value: parentbased_traceidratio }
- { name: OTEL_TRACES_SAMPLER_ARG, value: {{ .sampleRatio | default "0.1" | quote }} }
- { name: APP_ENV, value: {{ .environment | default "production" | quote }} }
{{- end }}
{{- end }}
{{- end -}}
