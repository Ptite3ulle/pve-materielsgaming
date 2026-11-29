# Déployer un laboratoire Proxmox avec VM Ubuntu, accès Web et SSH

> Guide pédagogique basé sur le laboratoire HPE du projet. Les adresses privées
> sont conservées pour rendre les exemples concrets. L’adresse IP publique est
> notée `XXX_IP_PUBLIQUE_XXX`. Les identifiants et valeurs secrètes utilisent
> des placeholders explicites, par exemple `XXX_UTILISATEUR_LINUX_XXX` ou
> `XXX_PHRASE_SECRETE_XXX`.
>
> **Placeholders à remplacer :**
> <img src="images/placeholder-ip-publique.svg" alt="XXX_IP_PUBLIQUE_XXX" height="18"> : IPv4 publique de la connexion.<br>
> <img src="images/placeholder-utilisateur-linux.svg" alt="XXX_UTILISATEUR_LINUX_XXX" height="18"> : nom du compte Linux sur la VM.<br>
> <img src="images/placeholder-phrase-secrete.svg" alt="XXX_PHRASE_SECRETE_XXX" height="18"> : phrase secrète de la clé privée SSH. Ne pas la publier.<br>
> <img src="images/placeholder-commentaire-cle.svg" alt="XXX_COMMENTAIRE_CLE_XXX" height="18"> : étiquette facultative associée à la clé SSH.

## Sommaire

- [Objectif et architecture](#architecture-laboratoire)
- [Vocabulaire](#vocabulaire)
- [Légende des validations](#légende-des-validations)
- [1. Installer Proxmox](#etape-proxmox)
- [2. Créer les quatre VM](#etape-vm)
- [3. Raccorder les VM au réseau local](#etape-reseau-vm)
- [4. Configurer la Livebox Orange](#etape-livebox-nat)
- [5. Relever l’IP publique et demander le sous-domaine](#etape-ip-dns)
- [6. Installer Nginx](#etape-nginx)
- [7. Installer Let's Encrypt et forcer HTTPS](#etape-https)
- [8. Sécuriser SSH par clé](#etape-ssh)
- [9. Tester depuis le réseau mobile](#etape-tests-externes)
- [10. Vérifier le cluster K3s](#etape-k3s)
- [Sécurité avant publication](#sécurité-avant-publication)

<a id="architecture-laboratoire"></a>
## Objectif et architecture

Le laboratoire décrit ici utilise un serveur physique HPE avec Proxmox VE et
quatre machines virtuelles Ubuntu :

| Machine | Adresse privée | Rôle |
| --- | --- | --- |
| Serveur physique HPE / Proxmox | `192.168.1.10` | Hôte physique et hyperviseur |
| VM - Nœud K3s `k3s-1` | `192.168.1.11` | Premier nœud du cluster |
| VM - Nœud K3s `k3s-2` | `192.168.1.12` | Deuxième nœud du cluster |
| VM - Nœud K3s `k3s-3` | `192.168.1.13` | Troisième nœud du cluster |
| VM - Serveur Web `ubuntu-web` | `192.168.1.14` | Serveur Web et accès SSH pour l’atelier |

La passerelle du réseau local est `192.168.1.1`.
Le serveur HPE est raccordé directement à la Livebox Orange par câble Ethernet.
Proxmox relie ensuite les VM au réseau local à l’aide de son bridge réseau.

```mermaid
flowchart TB
    Internet[Internet / réseau mobile] --> Livebox[Livebox Orange]
    Livebox -->|Câble Ethernet| Proxmox
    Livebox -->|NAT/PAT TCP 22, 80, 443| Web

    subgraph HPE["Serveur physique HPE"]
        Proxmox["Proxmox VE<br/>192.168.1.10"]
        subgraph VMs["VM hébergées par Proxmox"]
            Web["VM - Serveur Web et accès SSH pour l’atelier<br/>ubuntu-web - 192.168.1.14<br/>Nginx + HTTPS"]
            K1["VM - Nœud K3s<br/>k3s-1 - 192.168.1.11"]
            K2["VM - Nœud K3s<br/>k3s-2 - 192.168.1.12"]
            K3["VM - Nœud K3s<br/>k3s-3 - 192.168.1.13"]
        end
        Proxmox --> Web
        Proxmox --> K1
        Proxmox --> K2
        Proxmox --> K3
        K1 --- K2
        K2 --- K3
        K3 --- K1
    end

    Admin["PC d’administration"] -->|SSH par clé / tunnel| Web
    Web -. "Tunnel vers l’interface Proxmox 8006" .-> Proxmox
```

Les réglages de ressources ci-dessous sont ceux des trois VM K3s du laboratoire,
pas une règle universelle pour toutes les VM.

<a id="vocabulaire"></a>
## Avant de commencer : les mots importants

| Mot | Explication simple |
| --- | --- |
| Serveur physique | L’ordinateur réel qui contient les processeurs, la mémoire et les disques. Ici, c’est le HPE. |
| Hyperviseur | Le logiciel qui crée et pilote les ordinateurs virtuels. Ici, c’est Proxmox VE. |
| VM | Une machine virtuelle : un ordinateur créé par logiciel, avec son propre Ubuntu et sa propre adresse réseau. |
| Bridge réseau | Un « pont » qui relie la carte réseau virtuelle d’une VM au réseau local, comme si la VM était branchée au réseau. |
| Adresse IP privée | Adresse utilisée à la maison ou dans le réseau local ; elle n’est pas directement joignable depuis Internet. |
| Adresse IP publique | Adresse visible depuis Internet, affichée dans la page d’état de la Livebox Orange. |
| Redirection de port / NAT | Règle de la Livebox qui envoie une connexion entrante vers une VM précise. |
| DNS / sous-domaine | Nom facile à retenir qui pointe vers une adresse IP, par exemple le nom d’un site. |
| HTTP / HTTPS | HTTP transporte une page Web ; HTTPS chiffre l’échange entre le navigateur et le site. |
| Certificat TLS | Certificat qui permet au navigateur de vérifier l’identité du site et d’utiliser HTTPS. Let's Encrypt peut fournir ce certificat. |
| SSH | Connexion chiffrée qui ouvre un terminal distant sur une machine. |
| Clé SSH publique / privée | La clé publique est installée sur le serveur ; la clé privée reste sur le PC de son propriétaire et ne se partage jamais. |
| Cluster | Plusieurs VM configurées ensemble pour gérer les applications comme un seul groupe. |
| etcd / quorum | etcd garde l’état du cluster ; le quorum est le nombre minimum de serveurs qui doivent se mettre d’accord. |
| Nginx | Logiciel qui reçoit les demandes Web et renvoie une page ou transmet une demande à une application. |

### Comment utiliser ce guide

1. Suivre les étapes dans l’ordre. Les adresses `192.168.1.x` correspondent au
   réseau de ce laboratoire ; les remplacer seulement si le réseau local est
   différent.
2. Remplacer `XXX_IP_PUBLIQUE_XXX` par son IPv4 publique et les placeholders
   explicites par les valeurs adaptées.
3. Ne jamais recopier dans GitHub une vraie clé, un mot de passe, un jeton, une
   phrase secrète ou une adresse personnelle.
4. Les résultats annoncés dans ce guide correspondent aux contrôles réalisés
   dans le laboratoire.
5. Ne pas exécuter une commande d’installation ou de modification sur un
   serveur déjà en service sans comprendre son effet.

## Légende des validations

- **Réalisé et vérifié** : un résultat a été observé dans le laboratoire.
Les commandes et résultats sont présentés dans le contexte où ils ont été
exécutés.

## Mode d’emploi du tutoriel

Le guide se suit dans l’ordre. Chaque commande est accompagnée de la machine où
elle doit être lancée et, lorsqu’un test a été réalisé, du résultat observé.
Ne copie pas une sortie de terminal comme si c’était une commande.

| Où tu te trouves | Comment le reconnaître | Exemples de commandes |
| --- | --- | --- |
| PowerShell sur le PC Windows | L’invite ressemble à `PS C:\...>` | `ssh`, `ssh-keygen`, commandes Windows |
| Terminal SSH de `ubuntu-web` | L’invite ressemble à `XXX_UTILISATEUR_LINUX_XXX@ubuntu-web:~$` | `sudo apt`, `nginx`, `certbot`, `curl` |
| Terminal SSH d’un nœud K3s | L’invite ressemble à `XXX_UTILISATEUR_LINUX_XXX@k3s-1:~$` | `sudo k3s kubectl`, commandes K3s |
| Interface Proxmox | Page Web de gestion de l’hyperviseur | Création et réglage des VM |
| Interface Livebox Orange | Page Web d’administration de la Livebox | Redirections NAT des ports |

### Résumé des résultats vérifiés

| Partie | Résultat |
| --- | --- |
| Proxmox et VM | Proxmox installé sur le HPE ; une VM Web et trois VM K3s préparées. |
| Réseau | Les nœuds K3s communiquent sur le réseau local ; les redirections TCP 22, 80 et 443 sont configurées vers `ubuntu-web`. |
| Web et HTTPS | Nginx répond ; le certificat Let's Encrypt est déployé ; HTTP redirige en 301 vers HTTPS et HTTPS répond en 200. |
| Tests depuis l’extérieur | Le navigateur en 4G/5G a affiché HTTPS avec le cadenas ; SSH a fonctionné via le partage mobile. |
| SSH | Clés testées sur les trois nœuds K3s ; mot de passe SSH et connexion directe en `root` désactivés sur ces nœuds. |
| Cluster | Les trois serveurs K3s sont `Ready`. |
| Renouvellement TLS | La simulation `certbot renew --dry-run` a réussi sur `ubuntu-web`. |

<a id="etape-proxmox"></a>
## 1. Installer Proxmox

### Procédure

La procédure générale ci-dessous décrit l’installation effectuée sur le HPE.
Les valeurs confidentielles sont remplacées par des placeholders explicites.

1. Télécharger l’ISO officielle de Proxmox VE et créer un support d’installation.
2. Démarrer le serveur physique sur ce support.
3. Dans l’installateur, sélectionner soigneusement le disque ou les disques
   destinés au système Proxmox.
4. Renseigner le pays, le fuseau horaire, le clavier, le mot de passe
   administrateur et une adresse courriel de gestion.
5. Configurer l’adresse de gestion du laboratoire sur `192.168.1.10`, ainsi que la
   passerelle et le nom d’hôte.
6. Terminer l’installation puis ouvrir l’interface Proxmox depuis un navigateur :

   ```text
   https://192.168.1.10:8006
   ```

### Résultat observé dans ce laboratoire

- Proxmox VE est installé sur le HPE et ses NVMe.
- L’interface de gestion a été utilisée sur le réseau local.
- Un pool ZFS `s3data` a été créé sur les quatre HDD en RAIDZ2 avec le
  chiffrement AES-256-GCM.
- La commande `zpool status s3data` a montré le pool en ligne, avec les quatre
  disques en ligne et aucune erreur signalée.
- `zfs get encryption,keyformat,keylocation,keystatus s3data` a confirmé le
  chiffrement, la phrase secrète comme format de clé et une clé disponible.

> **Attention :** l’installation de Proxmox peut effacer le disque sélectionné.
> Cette procédure décrit une installation neuve ; ne la relance pas sur un
> serveur déjà configuré sans avoir vérifié les disques et les sauvegardes.
> La phrase secrète ZFS n’est pas dans ce document : la conserver dans un
> gestionnaire de mots de passe et disposer d’une copie de récupération sûre.

<a id="etape-vm"></a>
## 2. Créer les quatre VM

### Création depuis l’interface Proxmox

Pour chaque VM, dans l’interface Proxmox :

1. Cliquer sur **Créer une VM**.
2. Choisir un identifiant et un nom.
3. Sélectionner l’ISO Ubuntu Server.
4. Choisir le stockage, le disque virtuel, le nombre de processeurs et la mémoire.
5. Rattacher la carte réseau au bridge qui mène au réseau local.
6. Démarrer la VM et installer Ubuntu Server.
7. Créer un compte Linux nominatif et installer OpenSSH.

### Paramètres réellement utilisés pour les nœuds K3s

| VM | vCPU | RAM | Disque système | Adresse de laboratoire |
| --- | ---: | ---: | ---: | --- |
| `k3s-1` | 2 | 8 Gio | 50 Gio sur `local-zfs` | `192.168.1.11` |
| `k3s-2` | 2 | 8 Gio | 50 Gio sur `local-zfs` | `192.168.1.12` |
| `k3s-3` | 2 | 8 Gio | 50 Gio sur `local-zfs` | `192.168.1.13` |

`ubuntu-web` est la quatrième VM ; ses ressources ne sont pas publiées ici.
Ubuntu Server 26.04.1 LTS a été installé sur les VM du laboratoire.

Contrôles effectués dans Ubuntu :

```bash
ip -br addr
ip route
systemctl is-active ssh
```

Ces commandes permettent de voir les interfaces et adresses, la passerelle et
l’état du serveur SSH.

<a id="etape-reseau-vm"></a>
## 3. Raccorder les VM au réseau local

Dans Proxmox, la carte réseau virtuelle de chaque VM est rattachée au bridge
connecté au réseau local. Dans Ubuntu, l’interface observée sur les VM K3s
s’appelle `ens18`.

Les VM utilisent les adresses privées présentées dans le tableau d’architecture.
Elles sont conservées dans cette documentation pour rendre les étapes
reproductibles.

Contrôles réseau réalisés :

```bash
ip -br addr
ip route
ping -c 2 192.168.1.11
```

Depuis `k3s-3`, les pings vers `k3s-1` et `k3s-2` ont répondu sans perte.

<a id="etape-livebox-nat"></a>
## 4. Configurer les redirections de ports

Une redirection NAT envoie un port reçu par la Livebox vers l’adresse d’une VM.
Le serveur HPE est raccordé directement à la Livebox Orange par câble Ethernet.

### Emplacement dans l’interface Orange

Depuis un appareil connecté au réseau local :

1. Ouvrir `http://192.168.1.1` et s’identifier sur l’interface de la Livebox
   Orange.
2. Sur la page **Paramètres avancés**, cliquer sur la tuile **Réseau**.
3. Dans la barre d’onglets de la page **Réseau**, ouvrir **NAT/PAT**.

La capture de l’onglet NAT/PAT montre trois règles activées, toutes dirigées vers
l’équipement `ubuntu-web` :

| Service affiché | Port externe | Protocole | Port interne | Équipement ciblé |
|---|---:|---|---:|---|
| `sshubuntu` | 22 | TCP | 22 | `ubuntu-web` |
| `nginxhttp` | 80 | TCP | 80 | `ubuntu-web` |
| `nginxhttps` | 443 | TCP | 443 | `ubuntu-web` |

Dans l’inventaire du laboratoire, `ubuntu-web` utilise `192.168.1.14`. Après un
changement d’adresse ou de nom d’équipement, vérifier que les règles ciblent
toujours la bonne VM.

La capture indique **Toutes** dans la colonne **IP externe** : les règles
acceptent donc les connexions entrantes depuis n’importe quelle adresse
Internet. Le port SSH `22` est exposé ; l’accès SSH du laboratoire est protégé
par clé, comme décrit à l’étape 8.

**Ne pas rediriger vers Internet** le port Proxmox `8006`, MySQL, S3 ou l’API
Kubernetes. L’interface Proxmox du laboratoire est utilisée à travers un tunnel
SSH.

**Résultat vérifié :** la capture de l’interface Livebox montre les règles TCP
22, 80 et 443 activées vers `ubuntu-web`. Le certificat HTTPS et la redirection
vers HTTPS ont également été configurés et vérifiés (étape 7).

<a id="etape-ip-dns"></a>
## 5. Relever l’adresse IP publique et demander un sous-domaine

### Résultat observé dans ce laboratoire

Le nom `XXXXXsup2vinci.materielsgaming.com` a été comparé à l’adresse IPv4 publique
observée depuis `ubuntu-web`. Les deux correspondaient. L’adresse publique est
notée `XXX_IP_PUBLIQUE_XXX` dans le guide.

### Procédure

1. Lire l’adresse WAN IPv4 dans la page d’état de la Livebox Orange.
2. Pour connaître l’adresse IPv4 vue depuis Internet, ouvrir
   [`https://api.ipify.org`](https://api.ipify.org) ou lancer depuis Ubuntu :

   ```bash
   curl -4 https://api.ipify.org
   ```

   La commande renvoie uniquement l’adresse IPv4 publique. La comparer avec
   l’adresse WAN affichée dans la Livebox.
3. Envoyer cette adresse à **Yug**, qui gère le DNS, avec le sous-domaine
   souhaité.
4. Lui demander la création d’un enregistrement DNS de type `A` pointant vers
   l’adresse publique.
5. Vérifier la résolution DNS depuis un terminal :

   ```bash
   dig +short XXXXXsup2vinci.materielsgaming.com
   ```

   L’adresse renvoyée doit correspondre à l’adresse WAN affichée par la Livebox.

Exemple de message, à compléter sans publier ses informations personnelles :

> Bonjour Yug, peux-tu créer l’enregistrement DNS
> `XXXXXsup2vinci.materielsgaming.com` de type `A` vers `XXX_IP_PUBLIQUE_XXX` ?
> Merci.

**Confidentialité :** l’IP publique de la connexion est remplacée par
`XXX_IP_PUBLIQUE_XXX`. Le nom DNS du projet est public et apparaît dans les exemples.

<a id="etape-nginx"></a>
## 6. Installer et tester le serveur Web

Sur `ubuntu-web`, Nginx a été installé et démarré :

```bash
sudo apt update
sudo apt install -y nginx
sudo systemctl enable --now nginx
```

Vérifications réalisées sur la VM :

```bash
sudo systemctl is-active nginx
curl -I http://localhost
```

Résultats observés : Nginx répondait `active` et la requête locale renvoyait
`HTTP/1.1 200 OK`.

Depuis un navigateur sur le réseau local, la page d’accueil Nginx a également
été affichée à l’adresse `192.168.1.11`, avant le déplacement de `ubuntu-web`
vers `192.168.1.14`.

<a id="etape-https"></a>
## 7. Protéger le site avec Let's Encrypt et HTTPS

### Configuration réalisée et vérifiée

Certbot et son module Nginx ont été installés sur `ubuntu-web`. Le bloc Nginx
utilise le nom DNS du projet, puis Certbot a obtenu et déployé le certificat
Let's Encrypt avec redirection HTTP vers HTTPS :

```bash
sudo apt update
sudo apt install -y certbot python3-certbot-nginx
sudo cp -a /etc/nginx/sites-available/default \
  "/etc/nginx/sites-available/default.before-certbot-$(date +%Y%m%d-%H%M%S)"
sudo nano /etc/nginx/sites-available/default
```

Dans Nano, remplacer `server_name _;` par
`server_name XXXXXsup2vinci.materielsgaming.com;`, enregistrer
avec **Ctrl+O**, Entrée, puis quitter avec **Ctrl+X**. Tester et recharger Nginx :

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Le test `nginx -t` doit indiquer que la syntaxe est correcte et que le test est
réussi. Ensuite, lancer Certbot :

```bash
sudo certbot --nginx --redirect -d XXXXXsup2vinci.materielsgaming.com
```

Dans cette commande, `--nginx` demande à Certbot de configurer le serveur Nginx,
et `--redirect` lui demande de rediriger automatiquement HTTP vers HTTPS.
Certbot demande aussi une adresse pour les alertes d’expiration ; la saisir
uniquement dans le terminal du serveur.

Lors des questions interactives, saisir une adresse courriel directement dans
le terminal, accepter les conditions de Let's Encrypt et choisir `N` à la
question facultative de partage de l’adresse avec l’EFF si l’on ne souhaite pas
recevoir ces courriels. Ne jamais publier cette adresse.

`curl -I` demande seulement les en-têtes HTTP. L’option `--resolve` force le test
à viser Nginx localement (`127.0.0.1`) tout en conservant le nom de domaine
nécessaire à la sélection du certificat :

```bash
curl -I --resolve XXXXXsup2vinci.materielsgaming.com:80:127.0.0.1 \
  http://XXXXXsup2vinci.materielsgaming.com
curl -I --resolve XXXXXsup2vinci.materielsgaming.com:443:127.0.0.1 \
  https://XXXXXsup2vinci.materielsgaming.com
```

La première commande a renvoyé `301 Moved Permanently` avec une destination en
`https://`. La seconde a renvoyé `200 OK` sans erreur de certificat.

Depuis un téléphone en 4G/5G, Wi-Fi désactivé, l’adresse saisie en HTTP a
basculé vers HTTPS et le navigateur a affiché le cadenas.

### Vérification du renouvellement automatique

Le test de renouvellement a réussi sur `ubuntu-web` :

```bash
sudo certbot renew --dry-run
```

Certbot a indiqué que toutes les simulations de renouvellement avaient réussi.
La commande a été exécutée dans une session SSH sur Ubuntu, et non dans
PowerShell. L’option `--dry-run` simule un renouvellement ; elle ne remplace pas
le certificat de production.

<a id="etape-ssh"></a>
## 8. Sécuriser SSH avec des clés

### Principe

- La **clé privée** reste sur l’ordinateur de son propriétaire et est protégée
  par une phrase secrète.
- La **clé publique** est ajoutée au compte Linux du serveur.
- Chaque membre utilise un compte individuel.
- Ne jamais envoyer la clé privée, un mot de passe ou une phrase secrète.

### Créer une clé sur Windows

Dans PowerShell :

```powershell
ssh-keygen -t ed25519 -a 64 -C "XXX_COMMENTAIRE_CLE_XXX"
```

Définir une phrase secrète lorsque le programme la demande. Afficher uniquement
la clé publique :

```powershell
Get-Content "$env:USERPROFILE\.ssh\id_ed25519.pub"
```

Transmettre cette ligne publique à l’administrateur. Le fichier sans `.pub` est
la clé privée : il ne quitte pas le PC.

### Ajouter la clé publique au compte Linux

La procédure ci-dessous montre comment ajouter une clé publique au compte Linux
qui doit se connecter. La clé privée et sa phrase secrète restent sur le poste.

Depuis une session d’administration autorisée sur la VM :

```bash
sudo adduser --disabled-password --gecos "" XXX_UTILISATEUR_LINUX_XXX
sudo install -d -m 700 -o XXX_UTILISATEUR_LINUX_XXX -g XXX_UTILISATEUR_LINUX_XXX /home/XXX_UTILISATEUR_LINUX_XXX/.ssh
sudo nano /home/XXX_UTILISATEUR_LINUX_XXX/.ssh/authorized_keys
```

Coller la ligne publique complète dans `authorized_keys`, enregistrer, puis
appliquer les permissions :

```bash
sudo chown XXX_UTILISATEUR_LINUX_XXX:XXX_UTILISATEUR_LINUX_XXX /home/XXX_UTILISATEUR_LINUX_XXX/.ssh/authorized_keys
sudo chmod 600 /home/XXX_UTILISATEUR_LINUX_XXX/.ssh/authorized_keys
sudo ssh-keygen -lf /home/XXX_UTILISATEUR_LINUX_XXX/.ssh/authorized_keys
```

Comparer l’empreinte affichée avec celle du fichier public sur le PC :

```powershell
ssh-keygen -lf "$env:USERPROFILE\.ssh\id_ed25519.pub"
```

### Tester la clé avant de désactiver les mots de passe

Depuis PowerShell :

```powershell
ssh -i "$env:USERPROFILE\.ssh\id_ed25519" XXX_UTILISATEUR_LINUX_XXX@192.168.1.14
```

Ouvrir une seconde session pour le test et conserver la session
d’administration. Désactiver l’authentification par mot de passe seulement
après avoir vérifié l’accès par clé.

Contrôles côté Ubuntu :

```bash
sudo sshd -t
sudo sshd -T | grep -E '^(pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|permitrootlogin) '
```

Dans la configuration vérifiée sur les nœuds du laboratoire, l’authentification
par clé est activée, l’authentification par mot de passe et interactive est
désactivée et la connexion SSH directe en `root` est désactivée.

### Résultats observés

- Les connexions par clé ont été testées sur les trois nœuds K3s.
- L’authentification par mot de passe et la connexion SSH directe en `root` y
  ont été désactivées.
- Le tunnel SSH vers Proxmox a été testé depuis un réseau extérieur.
- La connexion SSH à `ubuntu-web` a fonctionné depuis un PC relié au partage
  mobile 4G/5G du téléphone.
- Les clés publiques et jetons privés ne sont pas reproduits dans ce document.

<a id="etape-tests-externes"></a>
## 9. Tester l’accès depuis le réseau mobile

### Résultat observé dans ce laboratoire

Le test Web a été fait depuis un téléphone en 4G/5G avec son Wi-Fi désactivé.
L’accès HTTP a basculé vers HTTPS et le cadenas était visible. Le test SSH a été
fait depuis un PC relié au partage de connexion mobile.

Un contrôle Ping depuis plusieurs emplacements externes a également affiché
`4/4` réponses pour les sondes visibles sur la capture. L’adresse cible étant
masquée sur la capture partagée, celle-ci prouve la réponse aux sondes affichées,
mais ne permet pas de relire l’adresse testée.

### Procédure reproductible

1. Couper le Wi-Fi du téléphone et activer les données 4G/5G.
2. Dans le navigateur, ouvrir
   `http://XXXXXsup2vinci.materielsgaming.com` et vérifier la redirection vers
   `https://XXXXXsup2vinci.materielsgaming.com` avec le cadenas.
3. Pour tester SSH avec un ordinateur, le connecter au partage mobile du
   téléphone, puis lancer :

   ```powershell
   ssh -i "$env:USERPROFILE\.ssh\id_ed25519" XXX_UTILISATEUR_LINUX_XXX@XXXXXsup2vinci.materielsgaming.com
   ```

4. Pour un contrôle Ping depuis plusieurs régions, ouvrir `https://check-host.net`,
   sélectionner **Ping**, entrer l’adresse IP publique affichée par
   `https://api.ipify.org`, puis lancer le contrôle. La capture montre des
   réponses `4/4`.

> **Limite du Ping :** il vérifie les réponses ICMP, pas l’ouverture des ports
> TCP `22`, `80` ou `443`. Pour le Web et SSH, les tests réels depuis le réseau
> mobile décrits plus haut restent les validations correspondantes.

Un test effectué sur le même Wi-Fi que le serveur ne valide pas le chemin
depuis Internet.

<a id="etape-k3s"></a>
## 10. Comprendre et vérifier le cluster K3s

K3s est la distribution légère de Kubernetes utilisée dans le laboratoire.
Chaque nœud est un serveur K3s avec `etcd`. `etcd` garde l’état du cluster ;
avec trois serveurs, deux doivent rester disponibles pour conserver le quorum.

Les trois VM étant hébergées par le même HPE, le cluster ne protège pas d’une
panne du serveur physique.

### Préparer les nœuds

Le swap a été désactivé de façon persistante sur les trois VM. Les contrôles
utilisés étaient :

```bash
swapon --show
grep -n swap /etc/fstab
```

`swapon --show` ne renvoyait aucune ligne et l’entrée du swap était commentée.
UFW a été activé sur les trois nœuds avec des règles nécessaires aux échanges
internes du cluster ; les ports Kubernetes ne sont pas redirigés sur Internet.

### Initialiser `k3s-1`

Commande utilisée pour le premier serveur :

```bash
curl -sfL https://get.k3s.io | sudo sh -s - server \
  --cluster-init \
  --node-ip=192.168.1.11 \
  --advertise-address=192.168.1.11 \
  --flannel-iface=ens18 \
  --disable=traefik \
  --disable=servicelb
```

### Joindre `k3s-2` et `k3s-3`

Le jeton a été récupéré sur le premier serveur :

```bash
sudo cat /var/lib/rancher/k3s/server/node-token
```

Il a été saisi sans affichage dans le terminal de chaque nœud, puis utilisé
pour installer la même version de K3s en mode `server`, en pointant vers l’API
du premier nœud. Le jeton a été effacé de la variable de session après usage.
**Ne jamais mettre le vrai jeton dans un dépôt ou une capture.**

### Vérifier le cluster

```bash
sudo systemctl is-active k3s
sudo k3s kubectl get nodes -o wide
```

Résultat observé : `k3s-1`, `k3s-2` et `k3s-3` étaient tous `Ready` avec les
rôles `control-plane,etcd`, en version `v1.37.2+k3s1`.

## Sécurité avant publication

Avant de rendre le dépôt public :

- conserver les adresses IP privées du laboratoire, mais remplacer son IP
  publique par `XXX_IP_PUBLIQUE_XXX` si elle apparaît ;
- ne pas publier de nom de compte réel, courriel, mot de passe, clé privée,
  phrase secrète ou jeton ;
- vérifier qu’aucune clé privée, phrase secrète, mot de passe, jeton K3s ou
  fichier `.env` n’est ajouté ;
- relire les captures d’écran et masquer les informations avant de les ajouter ;
- ne jamais inclure l’interface Proxmox sur le port `8006` dans les règles NAT.

## Partager le guide

Ce document est en Markdown pour être lu directement sur GitHub. Après l’avoir
ajouté au dépôt public, partager sur Discord le lien GitHub vers ce fichier,
plutôt que de coller des secrets ou des captures non expurgées.
