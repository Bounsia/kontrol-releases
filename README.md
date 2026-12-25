# Kontrol by Bounsia

**Français** · [English below](#english)

Kontrol pilote ton PC depuis ton téléphone pendant que tu joues ou que tu streames : scènes, macros, lumières, mises à jour, le tout sur ton réseau privé. Cette page sert à télécharger Kontrol.

## Télécharger

1. Ouvre la page [Releases](../../releases/latest).
2. Télécharge le fichier **`Kontrol_<version>_x64-setup.exe`** (Windows 10 ou 11, 64 bits).
3. Lance-le. L'installation se fait pour ton compte Windows seulement : pas de demande d'administrateur. Un raccourci « Kontrol » est ajouté au menu Démarrer (pas d'icône sur le bureau).

Déjà installé ? Le plus simple et le plus sûr : laisse Kontrol se mettre à jour tout seul avec son bandeau. Si tu relances quand même l'installeur à la main, Windows ouvre une page de maintenance : choisis **« Ne pas désinstaller »** (pas « Désinstaller avant d'installer », parfois coché d'office), et ne coche jamais **« Supprimer les données de l'application »** : tu perdrais tes réglages et le lien avec ton téléphone.

## L'écran bleu « Windows a protégé votre ordinateur »

Kontrol est une petite appli indépendante : Windows ne la connaît pas encore, donc SmartScreen te prévient au premier lancement. Ce n'est pas une erreur.

1. Clique sur **Informations complémentaires**.

   ![SmartScreen, étape 1 : cliquer sur Informations complémentaires](images/smartscreen-1.png)

2. Clique sur **Exécuter quand même**.

   ![SmartScreen, étape 2 : cliquer sur Exécuter quand même](images/smartscreen-2.png)

## Essayer sans installer

La [démo en ligne](https://bounsia.github.io/kontrol-releases/demo/) montre Kontrol sur ton téléphone, avec un faux PC en face. Rien n'est réel, rien n'est envoyé.

## Relier ton téléphone

- **Chez toi** : sur un nouveau PC, le téléphone se relie par le Wi-Fi, sans rien d'autre à installer. L'assistant de Kontrol te guide.
- **Dehors, en 4G** : il faut [Tailscale](https://tailscale.com/download) (gratuit pour un usage personnel), sur le PC et sur le téléphone.

## Mises à jour

Kontrol te prévient quand une nouvelle version est prête. La version est vérifiée (signature) avant l'installation, tu choisis quand l'installer, jamais pendant un live, et un bouton te permet de revenir à la version précédente. Tes réglages, macros et modules sont gardés. Le réglage « Chercher les mises à jour » se coupe dans les réglages.

## Zéro serveur, zéro donnée collectée

Kontrol n'a aucun serveur et ne collecte aucune donnée : pas de compte, pas de statistiques, pas de rapport d'erreur envoyé. De base, la seule requête que Kontrol fait sur Internet est la lecture du fichier public des versions (`latest.json`) sur ce dépôt GitHub, pour savoir si une mise à jour existe. Les modules que tu allumes toi-même pour tes comptes (Twitch, Kick, YouTube, TikTok par Euler Stream, Spotify) parlent directement à ces services, sans passer par un serveur de Kontrol. Tout le reste reste entre ton PC et ton téléphone.

## Téléchargement officiel

Kontrol se télécharge **uniquement ici**, sur cette page GitHub, ou par le lien du forum « kontrol » du Discord XP Boosted. Un installeur trouvé ailleurs n'est pas officiel : ne le lance pas. Le vrai Kontrol ne demande jamais de mot de passe, de compte ni de paiement.

Une faille de sécurité ? Ne la publie pas : préviens Bounsia en privé sur le Discord.

## Licence

Kontrol by Bounsia est sous licence [PolyForm Noncommercial 1.0.0](LICENSE). Tu peux l'utiliser gratuitement pour un usage personnel et non commercial. La vente est interdite, le crédit à Bounsia est obligatoire, et une copie modifiée ne peut pas être diffusée sous le nom « Kontrol by Bounsia ».

## Qui a fait Kontrol ?

Moi, c'est Bounsia. Je streame des jeux (Call of Duty DMZ, Rocket League…) et je code les outils dont j'ai besoin pour mes lives. Mon gros projet du moment : Kontrol.

[Twitch](https://www.twitch.tv/bounsia) · [YouTube](https://www.youtube.com/@Bounsia-live) · [TikTok](https://www.tiktok.com/@bounsia) · [Instagram](https://www.instagram.com/bounsia) · [Discord](https://discord.gg/795CSnd7TM)

## Besoin d'aide ?

Viens sur le [Discord](https://discord.gg/795CSnd7TM).

---

<a id="english"></a>

# Kontrol by Bounsia (English)

Kontrol controls your PC from your phone while you game or stream: scenes, macros, lights, updates, all over your private network. This page is where you download Kontrol.

## Download

1. Open the [Releases](../../releases/latest) page.
2. Download **`Kontrol_<version>_x64-setup.exe`** (Windows 10 or 11, 64-bit).
3. Run it. It installs for your Windows account only: no administrator prompt. A "Kontrol" shortcut is added to the Start menu (no desktop icon).

Already installed? The easiest and safest way: let Kontrol update itself from its banner. If you run the installer by hand anyway, Windows shows a maintenance page: choose **"Do not uninstall"** (not "Uninstall before installing", which may be pre-selected), and never tick **"Delete the application data"**: you would lose your settings and your phone link.

## The blue "Windows protected your PC" screen

Kontrol is a small independent app that Windows does not know yet, so SmartScreen warns you the first time. This is not an error.

1. Click **More info**.

   ![SmartScreen, step 1: click More info](images/smartscreen-1.png)

2. Click **Run anyway**.

   ![SmartScreen, step 2: click Run anyway](images/smartscreen-2.png)

## Try it without installing

The [online demo](https://bounsia.github.io/kontrol-releases/demo/) shows Kontrol on your phone with a pretend PC. Nothing is real, nothing is sent.

## Link your phone

- **At home**: on a new PC, the phone links over Wi-Fi, with nothing else to install. Kontrol's assistant guides you.
- **Away from home, on 4G**: you need [Tailscale](https://tailscale.com/download) (free for personal use) on the PC and on the phone.

## Updates

Kontrol tells you when a new version is ready. The update is signature-checked before installing, you choose when to install it, never during a live, and a button lets you go back to the previous version. Your settings, macros and modules are kept. The "Check for updates" setting can be turned off in the settings.

## Zero servers, zero data collected

Kontrol has no server and collects no data: no account, no statistics, no crash reports sent. Out of the box, the only request Kontrol makes over the Internet is reading the public versions file (`latest.json`) on this GitHub repository, to know whether an update exists. The modules you turn on yourself for your accounts (Twitch, Kick, YouTube, TikTok through Euler Stream, Spotify) talk directly to those services, never through a Kontrol server. Everything else stays between your PC and your phone.

## Official download

Kontrol is downloaded **only here**, on this GitHub page, or through the link in the "kontrol" forum of the XP Boosted Discord. An installer found anywhere else is not official: do not run it. The real Kontrol never asks for a password, an account or a payment.

Found a security issue? Please don't post it publicly: tell Bounsia privately on Discord.

## License

Kontrol by Bounsia is licensed under [PolyForm Noncommercial 1.0.0](LICENSE). You may use it for free for personal, non-commercial purposes. Selling it is forbidden, credit to Bounsia is required, and a modified copy may not be distributed under the name "Kontrol by Bounsia".

## Who made Kontrol?

I'm Bounsia. I stream games (Call of Duty DMZ, Rocket League…) and I code the tools I need for my streams. My big project right now: Kontrol.

[Twitch](https://www.twitch.tv/bounsia) · [YouTube](https://www.youtube.com/@Bounsia-live) · [TikTok](https://www.tiktok.com/@bounsia) · [Instagram](https://www.instagram.com/bounsia) · [Discord](https://discord.gg/795CSnd7TM)

## Need help?

Join the [Discord](https://discord.gg/795CSnd7TM).
