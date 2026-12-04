{{/*
Expand the name of the chart.
*/}}
{{- define "gitcd-site.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Create a default fully qualified app name.
We truncate at 63 chars because some Kubernetes name fields are limited to
this (by the DNS naming spec).
*/}}
{{- define "gitcd-site.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "gitcd-site.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Selector labels. Deliberately excludes app.kubernetes.io/version: a selector
must stay stable across an image upgrade, matchLabels is immutable once a
Deployment exists.
*/}}
{{- define "gitcd-site.selectorLabels" -}}
app.kubernetes.io/name: {{ include "gitcd-site.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/*
Common labels.
*/}}
{{- define "gitcd-site.labels" -}}
helm.sh/chart: {{ include "gitcd-site.chart" . }}
{{ include "gitcd-site.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
ServiceAccount name.
*/}}
{{- define "gitcd-site.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "gitcd-site.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/*
The trusted proxy list as the route guard and TRUSTED_PROXIES read it: the value
of config.trustedProxyCidrs trimmed, or empty when it holds no entry. A value of
only commas and whitespace holds no entry, since the site trims every entry and
drops an empty one. One helper keeps the guard and the variable in agreement: a
value the guard refuses is never rendered. Called with the root context.
*/}}
{{- define "gitcd-site.trustedProxies" -}}
{{- $v := .Values.config.trustedProxyCidrs | default "" | trim -}}
{{- if $v | replace "," "" | trim -}}
{{- $v -}}
{{- end -}}
{{- end -}}

{{/*
The port of config.umami.url, which the Umami egress rule opens: the port the
URL names, else 80 for http and 443 for anything else. Called with the root
context.
*/}}
{{- define "gitcd-site.umamiPort" -}}
{{- $url := urlParse .Values.config.umami.url -}}
{{- $port := regexFind ":[0-9]+$" (get $url "host") | trimPrefix ":" -}}
{{- if $port -}}
{{- $port -}}
{{- else if eq (get $url "scheme") "http" -}}
80
{{- else -}}
443
{{- end -}}
{{- end -}}
