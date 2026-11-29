<div align="center">

# Projet Cloud Computing - Materielsgaming

### Infrastructure systèmes & réseaux - dossier de preuves

**Benoît CARRIC**  
**B3 SRC 2026-2027 - Sup de Vinci**

[Profil GitHub](https://github.com/Ptite3ulle) ·
[Dépôt du projet](https://github.com/Ptite3ulle/pve-materielsgaming)

[Ouvrir le guide complet](docs/guide-infrastructure-proxmox-ubuntu-k3s.md)

[![Infrastructure](https://img.shields.io/badge/INFRASTRUCTURE-PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#architecture-laboratoire)
[![K3s](https://img.shields.io/badge/K3S-3%2F3_READY-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-k3s)
[![HTTPS](https://img.shields.io/badge/HTTPS-PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-https)
[![SSH](https://img.shields.io/badge/SSH-TEST_MOBILE_PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-tests-externes)

</div>

<p align="center">
  <sub>Menu du tutoriel - chaque lien ouvre directement l’étape correspondante</sub>
</p>

---

## Présentation

> **Atelier en cours** - Nous allons réaliser ensemble, étape par étape, la mise
> en place de l’infrastructure Materielsgaming. Le tutoriel sert de fil
> conducteur : chaque manipulation est expliquée, puis vérifiée avec le résultat
> attendu et les preuves disponibles.

Ce dossier accompagne l’atelier, du raccordement du HPE et de l’installation de
Proxmox jusqu’aux contrôles du serveur Web, de SSH et du cluster K3s.

**Installer → Raccorder → Sécuriser → Tester → Vérifier**

> [!IMPORTANT]
> Les adresses privées du laboratoire sont conservées. L’adresse publique est
> remplacée par `XXX_IP_PUBLIQUE_XXX`.
> Les identifiants et secrets utilisent des placeholders explicites.

**Repères à remplacer dans les commandes :**

| Placeholder (texte à remplacer) | Signification |
|---|---|
| `XXX_IP_PUBLIQUE_XXX` | Adresse IPv4 publique du laboratoire. |
| `XXX_UTILISATEUR_LINUX_XXX` | Nom du compte Linux créé sur la VM. |
| `XXX_PHRASE_SECRETE_XXX` | Phrase secrète de la clé SSH ; ne jamais la publier. |
| `XXX_COMMENTAIRE_CLE_XXX` | Étiquette descriptive facultative donnée à la clé SSH. |

## Architecture réelle

La **Livebox Orange** est la box Internet. Le **HPE** est le serveur physique.
**Proxmox VE est installé sur le HPE** et héberge les quatre machines virtuelles
Ubuntu.

```mermaid
%%{init: {"flowchart": {"useMaxWidth": true, "nodeSpacing": 35, "rankSpacing": 42, "padding": 32, "diagramPadding": 38}, "themeVariables": {"fontSize": "24px"}}}%%
flowchart TB
    Internet["Internet"] --> Livebox["Livebox Orange<br/>192.168.1.1"]
    Livebox -->|"Ethernet LAN"| PVE

    subgraph HPE["Serveur physique HPE"]
        direction TB
        PVE["Proxmox VE<br/>192.168.1.10"]
        subgraph VMs["VM hébergées par Proxmox"]
            direction TB
            Web["ubuntu-web<br/>192.168.1.14"]
            subgraph K3s["Cluster K3s - trois VM"]
                direction TB
                K1["k3s-1<br/>192.168.1.11"]
                K2["k3s-2<br/>192.168.1.12"]
                K3["k3s-3<br/>192.168.1.13"]
            end
        end
        PVE --> VMs
    end
```

La Livebox redirige les ports TCP 22, 80 et 443 vers `ubuntu-web`. L’interface
Proxmox (port 8006) n’est pas exposée sur Internet ; l’administration utilise
un tunnel SSH.

| Élément | Adresse privée | Rôle |
|---|---|---|
| Livebox Orange | `192.168.1.1` | Passerelle et redirections NAT/PAT |
| Serveur HPE / Proxmox VE | `192.168.1.10` | Hôte physique et hyperviseur |
| `k3s-1` | `192.168.1.11` | VM - Nœud K3s |
| `k3s-2` | `192.168.1.12` | VM - Nœud K3s |
| `k3s-3` | `192.168.1.13` | VM - Nœud K3s |
| `ubuntu-web` | `192.168.1.14` | VM - Serveur Web et accès SSH pour l’atelier |

## Menu du tutoriel

| Étape | Sujet | Accès direct |
|---:|---|---|
| 1 | Installer Proxmox sur le HPE | [Installation](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-proxmox) |
| 2 | Créer les quatre VM Ubuntu | [Création des VM](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-vm) |
| 3 | Relier les VM au LAN avec le bridge Proxmox | [Réseau local](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-reseau-vm) |
| 4 | Configurer les ports dans la Livebox Orange | [Réseau NAT/PAT](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-livebox-nat) |
| 5 | Trouver l’IP publique et demander le DNS à Yug | [IP publique et DNS](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-ip-dns) |
| 6 | Installer et vérifier Nginx | [Serveur Web](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-nginx) |
| 7 | Installer Let’s Encrypt et forcer HTTPS | [Certificat HTTPS](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-https) |
| 8 | Configurer SSH par clé et passphrase | [Sécurité SSH](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-ssh) |
| 9 | Tester HTTP, HTTPS et SSH depuis la 4G/5G | [Tests externes](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-tests-externes) |
| 10 | Vérifier les trois nœuds K3s | [Cluster K3s](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#etape-k3s) |

## Résultats vérifiés

| Contrôle | Résultat |
|---|---|
| Pool ZFS `s3data` | RAIDZ2 chiffré, pool en ligne |
| Cluster K3s | Trois nœuds `Ready` |
| Livebox Orange | Redirections TCP 22, 80 et 443 vers `ubuntu-web` |
| Nginx | Réponse HTTP locale |
| HTTPS | HTTP `301` vers HTTPS, puis HTTPS `200` |
| Test en 4G/5G | Page HTTPS et cadenas visibles |
| SSH externe | Connexion par clé via partage mobile |
| Certificat | Simulation de renouvellement `certbot renew --dry-run` réussie |
| Ping externe | Réponses `4/4` pour les sondes affichant un résultat ; le Ping teste ICMP, pas les ports TCP |

## Quelques commandes du tutoriel

Sur Ubuntu, pour afficher l’adresse IPv4 publique :

```bash
curl -4 https://api.ipify.org
```

Sur `ubuntu-web`, pour tester la simulation de renouvellement du certificat :

```bash
sudo certbot renew --dry-run
```

Sur un nœud K3s, pour vérifier l’état du cluster :

```bash
sudo k3s kubectl get nodes -o wide
```

Le [guide complet](docs/guide-infrastructure-proxmox-ubuntu-k3s.md) précise où
lancer chaque commande, le résultat attendu et les contrôles associés.

## Sécurité

- La clé privée SSH reste sur le poste ; seule la clé publique est installée sur
  le serveur.
- Ne pas publier de mot de passe, phrase secrète, jeton, clé privée ni fichier
  `.env`.
- Ne pas rediriger vers Internet Proxmox `8006`, MySQL, S3 ou l’API Kubernetes.
- Remplacer l’IP publique par `XXX_IP_PUBLIQUE_XXX` dans tout document public.

<div align="center">

[↑ Retour en haut](#projet-cloud--materielsgaming) ·
[Ouvrir le guide pas à pas →](docs/guide-infrastructure-proxmox-ubuntu-k3s.md)

</div>
