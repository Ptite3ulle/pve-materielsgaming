---
layout: default
title: Accueil de l’atelier
---

# Projet Cloud Computing - Materielsgaming

## Atelier en cours

Nous allons réaliser ensemble, étape par étape, la mise en place du laboratoire.
Le menu reste accessible à gauche pendant la lecture ; les liens de bas de page
permettent de revenir à l’accueil, en haut de page ou de passer à l’étape
précédente ou suivante.

## Architecture du projet

### Infrastructure

Le serveur physique HPE est raccordé directement à la Livebox Orange. Proxmox VE
est installé sur le HPE et héberge les VM Ubuntu.

- [Tutoriel d’infrastructure - Proxmox, réseau, Web, SSH et K3s]({{ site.baseurl }}/guide/)

### Application - frontend et backend

L’application du dépôt est organisée en deux parties, pilotées ensemble par
`compose.yaml` :

| Partie | Dossier | Fonction |
|---|---|---|
| Frontend | [`frontend/`](https://github.com/Ptite3ulle/pve-materielsgaming/tree/main/frontend) | Page Web servie par Nginx ; appelle l’API sur `/api/health`. |
| Backend | [`backend/`](https://github.com/Ptite3ulle/pve-materielsgaming/tree/main/backend) | API FastAPI avec route de santé `/api/health`. |
| Assemblage | [`compose.yaml`](https://github.com/Ptite3ulle/pve-materielsgaming/blob/main/compose.yaml) | Déclare les services `frontend` et `api` et leur connexion. |

Ces liens ouvrent le code source dans le dépôt. La documentation décrit la
structure observée ; elle ne prétend pas que l’application a été déployée ou
testée ici.
