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
One NetworkPolicy peer from a dict with the optional keys namespaceSelector,
podSelector (each a map of labels, rendered as matchLabels) and cidr. An empty
dict renders "{}", which callers must not use: they test for a non empty
selector first. namespaceSelector and podSelector in one peer mean "pods with
these labels in namespaces with these labels" (both must match). A cidr
renders an ipBlock peer instead.
*/}}
{{- define "gitcd-site.networkPolicy.peer" -}}
{{- $peer := dict -}}
{{- with .cidr -}}
{{- $_ := set $peer "ipBlock" (dict "cidr" .) -}}
{{- end -}}
{{- with .namespaceSelector -}}
{{- $_ := set $peer "namespaceSelector" (dict "matchLabels" .) -}}
{{- end -}}
{{- with .podSelector -}}
{{- $_ := set $peer "podSelector" (dict "matchLabels" .) -}}
{{- end -}}
{{- toYaml $peer -}}
{{- end -}}

{{/*
The DNS egress rule: UDP and TCP 53, scoped to the destination in
networkPolicy.dns (default kube-dns in kube-system). Null both selectors for a
port only rule. Called with the networkPolicy values.
*/}}
{{- define "gitcd-site.networkPolicy.dnsRule" -}}
- ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
  {{- $dns := .dns | default dict }}
  {{- if or $dns.namespaceSelector $dns.podSelector }}
  to:
    - {{- include "gitcd-site.networkPolicy.peer" (dict "namespaceSelector" $dns.namespaceSelector "podSelector" $dns.podSelector) | nindent 6 }}
  {{- end }}
{{- end -}}
