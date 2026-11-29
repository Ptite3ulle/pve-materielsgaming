---
layout: default
title: Tutoriel complet
permalink: /guide/
---

{% capture guide_content %}{% include_relative guide-infrastructure-proxmox-ubuntu-k3s.md %}{% endcapture %}
{{ guide_content | markdownify }}
