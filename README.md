<div align="center">

# Projet Cloud â€” Materielsgaming

### Infrastructure systÃ¨mes & rÃ©seaux Â· dossier de projet

**B3 SRC 2026â€“2027 Â· Sup de Vinci**

[Profil GitHub : Ptite3ulle](https://github.com/Ptite3ulle) Â·
[DÃ©pÃ´t du projet](https://github.com/Ptite3ulle/pve-materielsgaming)

[![Infrastructure](https://img.shields.io/badge/INFRASTRUCTURE-PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md)
[![Cluster K3s](https://img.shields.io/badge/K3S-3%2F3_READY-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#10-comprendre-et-vÃ©rifier-le-cluster-k3s)
[![HTTPS](https://img.shields.io/badge/HTTPS-PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#7-protÃ©ger-le-site-avec-lets-encrypt-et-https)
[![SSH](https://img.shields.io/badge/SSH-TEST_MOBILE_PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#9-tester-laccÃ¨s-depuis-le-rÃ©seau-mobile)
[![Renouvellement TLS](https://img.shields.io/badge/TLS-DRY--RUN_PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#7-protÃ©ger-le-site-avec-lets-encrypt-et-https)

</div>

<p align="center">
  <sub>Tableau de bord â€” sÃ©lectionner un statut pour consulter le guide correspondant</sub>
</p>

---

## Vue dâ€™ensemble

Ce projet documente le raccordement direct du serveur HPE Ã  la Livebox Orange,
puis la mise en place et les vÃ©rifications de lâ€™infrastructure auto-hÃ©bergÃ©e
pour Materielsgaming.

**PrÃ©parer â†’ Configurer â†’ SÃ©curiser â†’ Tester â†’ Documenter**

| Environnement | RÃ´le dans le projet |
|---|---|
| **HPE avec Proxmox VE** | Serveur raccordÃ© directement Ã  la Livebox Orange par Ethernet ; il hÃ©berge quatre VM Ubuntu, le stockage ZFS, lâ€™accÃ¨s Web sÃ©curisÃ© et le cluster K3s. |

> [!IMPORTANT]
> Les adresses privÃ©es du laboratoire sont conservÃ©es. Lâ€™adresse IP publique est
> remplacÃ©e par `<ADRESSE_PUBLIC>`. Les identifiants, mots de passe, courriels,
> clÃ©s privÃ©es, phrases secrÃ¨tes et jetons ne sont pas publiÃ©s.

## Architecture et adressage

### HÃ´te Proxmox et VM

| Machine | Adresse IPv4 privÃ©e | Fonction |
|---|---|---|
| Proxmox VE | `192.168.1.10` | Hyperviseur sur le serveur HPE |
| `k3s-1` | `192.168.1.11` | Serveur K3s et membre etcd |
| `k3s-2` | `192.168.1.12` | Serveur K3s et membre etcd |
| `k3s-3` | `192.168.1.13` | Serveur K3s et membre etcd |
| `ubuntu-web` | `192.168.1.14` | Nginx, HTTPS et point dâ€™entrÃ©e SSH |
| Livebox Orange | `192.168.1.1` | Passerelle du rÃ©seau local |

```mermaid
flowchart TD
    Internet --> Box[Livebox Orange<br/>redirections ciblÃ©es]
    Box --> Web[ubuntu-web<br/>Nginx + HTTPS + SSH]
    Web -. tunnel SSH .-> PVE[Proxmox VE<br/>HPE]
    PVE --> K1[k3s-1<br/>server + etcd]
    PVE --> K2[k3s-2<br/>server + etcd]
    PVE --> K3[k3s-3<br/>server + etcd]
    K1 --- K2
    K2 --- K3
    K3 --- K1
```

Les trois VM K3s ont chacune 2 vCPU, 8 Gio de mÃ©moire et un disque systÃ¨me de
50 Gio sur `local-zfs`. Elles partagent le mÃªme hÃ´te physique : le cluster ne
reprÃ©sente pas trois serveurs physiques indÃ©pendants.

## Navigation

| Partie | Contenu |
|---|---|
| [01 â€” Architecture](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#objectif-et-architecture) | HPE, Livebox Orange, machines et adresses privÃ©es |
| [02 â€” Proxmox et stockage](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#1-installer-proxmox) | Installation, pool ZFS et VM |
| [03 â€” RÃ©seau local](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#3-raccorder-les-vm-au-rÃ©seau-local) | CÃ¢ble Ethernet, bridge Proxmox et contrÃ´les rÃ©seau |
| [04 â€” Redirections Orange](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#4-configurer-les-redirections-de-ports) | Emplacement NAT/PAT dans lâ€™interface Livebox |
| [05 â€” DNS, Nginx et HTTPS](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#5-relever-ladresse-ip-publique-et-demander-un-sous-domaine) | DNS, serveur Web, certificat et redirection |
| [06 â€” SSH](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#8-sÃ©curiser-ssh-avec-des-clÃ©s) | AccÃ¨s par clÃ© et tunnel dâ€™administration |
| [07 â€” K3s](docs/guide-infrastructure-proxmox-ubuntu-k3s.md#10-comprendre-et-vÃ©rifier-le-cluster-k3s) | Trois serveurs, etcd et contrÃ´les du cluster |
| [08 â€” Guide complet](docs/guide-infrastructure-proxmox-ubuntu-k3s.md) | Tutoriel pas Ã  pas |

## Recette de lâ€™infrastructure

| ContrÃ´le | RÃ©sultat observÃ© |
|---|---|
| Pool de stockage `s3data` | RAIDZ2 chiffrÃ©, pool en ligne |
| NÅ“uds K3s | 3 nÅ“uds `Ready` |
| RÃ©seau local des nÅ“uds | Communication vÃ©rifiÃ©e |
| Nginx | Service actif et rÃ©ponse HTTP locale |
| DNS et redirections Livebox | Nom DNS rÃ©solu ; TCP 22, 80 et 443 dirigÃ©s vers `ubuntu-web` |
| Redirection HTTP â†’ HTTPS | **PASS â€” HTTP 301** |
| RÃ©ponse HTTPS | **PASS â€” HTTP 200, certificat acceptÃ©** |
| Test Web en 4G/5G | **PASS â€” HTTPS et cadenas visibles** |
| Test SSH via partage mobile | **PASS** |
| Ping externe multi-sites | **4/4 rÃ©ponses pour les sondes affichant un rÃ©sultat** |
| Renouvellement du certificat | **PASS â€” `certbot renew --dry-run`** |

Les dÃ©tails et commandes de contrÃ´le sont dans le
[guide dâ€™infrastructure](docs/guide-infrastructure-proxmox-ubuntu-k3s.md).

## Conclusion

Le laboratoire Proxmox est opÃ©rationnel : il hÃ©berge quatre VM Ubuntu, dont un
serveur Web sÃ©curisÃ© en HTTPS et trois nÅ“uds K3s. Les tests dâ€™accÃ¨s Web et SSH
depuis le rÃ©seau mobile ainsi que la simulation de renouvellement TLS ont rÃ©ussi.

<div align="center">

[![Recette infrastructure](https://img.shields.io/badge/RECETTE-PASS-brightgreen)](docs/guide-infrastructure-proxmox-ubuntu-k3s.md)

[â†‘ Retour en haut](#projet-cloud--materielsgaming) Â·
[Guide pas Ã  pas â†’](docs/guide-infrastructure-proxmox-ubuntu-k3s.md)

</div>

## SÃ©curitÃ©

- Ne pas rediriger vers Internet lâ€™interface Proxmox `8006`, MySQL, S3 ou lâ€™API
  Kubernetes.
- La clÃ© privÃ©e SSH reste sur le poste de son propriÃ©taire ; seule la clÃ©
  publique est installÃ©e sur le serveur.
- Ne pas publier de mot de passe, courriel personnel, jeton, clÃ© privÃ©e, phrase
  secrÃ¨te ou fichier `.env`.
- Remplacer toute adresse IPv4 publique par `<ADRESSE_PUBLIC>`.

