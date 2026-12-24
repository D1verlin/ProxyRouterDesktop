# Proxy Router — Windows, Linux, iPhone (PWA) & Chrome Extension

<div align="center">

![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20iOS%20PWA%20%7C%20Chrome-black?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-Tauri%202%20%7C%20Rust%20%7C%20React%2019%20%7C%20PWA%20%7C%20QML%20%7C%20MV3-black?style=flat-square)
![Version](https://img.shields.io/badge/Version-v1.0.26-blue?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-black?style=flat-square)

**Высокопроизводительная кроссплатформенная экосистема для выборочного проксирования (Split Tunneling) доменов и приложений.**  
Поддержка **Windows** (Tauri 2 + React 19 + Rust), **Linux** (виджет Omarchy / Hyprland + CLI), **iPhone / iOS** (PWA-приложение `ppios.diverlin.ru` с динамическим PAC, подписками Shadowrocket/Sing-box/Stash, Apple Shortcuts и DoH `.mobileconfig`) и **Chrome / Chromium** (расширение Manifest V3), протоколов **HTTP**, **HTTPS (TLS)**, **SOCKS5**, встроенный DNS-бенчмарк и защита доступа через ядро Linux (**nftables + GOST v3**).

[Официальный сайт](https://pr.diverlin.ru/) • [iPhone PWA](https://ppios.diverlin.ru/) • [Релизы](https://github.com/D1verlin/ProxyRouterDesktop/releases) • [Руководство по настройке](SETUP_GUIDE.md) • [Виджет Omarchy (Linux)](omarchy-widget/README.md) • [Быстрый деплой сервера (GOST v3)](deploy-gost/README.md) • [Сообщить об ошибке](https://github.com/D1verlin/ProxyRouterDesktop/issues)

</div>

---

## Что это и зачем

**Proxy Router** решает проблему стабильного и быстрого доступа к заблокированным и региональным веб-сервисам (OpenAI ChatGPT, Anthropic Claude, Google Gemini, NotebookLM, AI Studio, GitHub Copilot, Midjourney, Perplexity, DeepL и др.), не замедляя весь интернет-трафик системы.

В отличие от классических VPN-клиентов, которые перенаправляют абсолютно весь сетевой трафик через удаленный сервер (что создает лаги в онлайн-играх, снижает скорость торрентов и блокирует доступ к локальным ресурсам вроде Госуслуг и банков), Proxy Router маршрутизирует через защищенный прокси **только указанные домены и приложения**, оставляя весь остальной трафик прямым (`DIRECT`).

---

## Архитектура системы

```mermaid
flowchart TD
    subgraph WindowsClient ["Клиентский ПК (Windows 10/11)"]
        UI["React 19 Frontend (Dark Monolith & Vela UI)"]
        Tauri["Tauri 2 Core (Rust Async Engine)"]
        PAC["Локальный PAC-сервер (127.0.0.1:8182)"]
        Forwarder["Локальный Proxy Forwarder (127.0.0.1:8183)"]
        DNS["DNS Benchmark & Netsh Switcher"]
        WinInet["Windows Internet Settings (WinInet / Registry)"]
        WinApps["Браузеры, IDE и Desktop-приложения"]

        UI <-->|"Tauri IPC"| Tauri
        Tauri -->|"Запуск"| PAC
        Tauri -->|"Двунаправленный мост"| Forwarder
        Tauri -->|"Управление адаптерами"| DNS
        Tauri -->|"Запись PAC URL / Forwarder"| WinInet
        WinInet -->|"Автоконфигурация"| WinApps
    end

    subgraph LinuxClient ["Клиентский ПК (Linux / Omarchy / Hyprland)"]
        QML["Omarchy Topbar Widget (QML / Quickshell)"]
        Globe["Интерактивная 3D Кибер-Планетка"]
        CTL["proxy_router_ctl.py (CLI Controller)"]
        Daemon["proxy_router_daemon.py (Служба)"]
        LinuxApps["Браузеры, Shell и консольные утилиты"]

        QML <-->|"State & Commands"| CTL
        QML --- Globe
        CTL <-->|"Local PAC & Forwarder"| Daemon
        Daemon -->|"Системный прокси & env.sh"| LinuxApps
    end

    subgraph iOSClient ["iPhone / iOS (PWA — ppios.diverlin.ru)"]
        PWA["Proxy Router PWA (React 19, Dark Monolith & Vela)"]
        WiFiPAC["iOS Wi-Fi Auto-Proxy (Dynamic PAC URL)"]
        IOSApps["Shadowrocket / Sing-box / Stash (LTE + Wi-Fi)"]
        Shortcuts["Apple Shortcuts (Авто-вайтлист Wi-Fi ↔ LTE)"]
        DoH["iOS DoH DNS (.mobileconfig)"]
    end

    subgraph ChromeClient ["Браузер (Chrome / Edge / Brave)"]
        Ext["Chrome Extension MV3 (chrome.proxy API)"]
    end

    subgraph VPS ["Удаленный VPS (GOST v3 + nftables + Apache/Caddy)"]
        NFT["nftables (Stealth Whitelist в ядре Linux)"]
        GOST["GOST v3 Engine (:3128 / :8443 / :1080)"]
        API["Node.js Whitelist, Rules, PAC & Sub API (:1135 / PM2 :4030)"]
        Bot["Telegram Bot & Web Auth (:8080)"]

        NFT -->|"Пакет от IP из вайтлиста"| GOST
        NFT -.->|"Пакет от чужого IP: молчаливый DROP"| Blackhole["Отброс пакетов (Stealth Mode)"]
        API -->|"Мгновенный апдейт (0.001s)"| NFT
        Bot -->|"Добавление IP по кнопке/команде"| NFT
    end

    Tauri -->|"POST /api/whitelist"| API
    CTL -->|"POST /api/whitelist"| API
    PWA <-->|"HTTPS /api/whitelist, /api/rules"| API
    WiFiPAC -->|"GET /pac/:token.pac"| API
    IOSApps -->|"GET /sub/{clash|singbox|shadowrocket}/:token"| API
    Shortcuts -->|"GET /api/quick-whitelist?token=..."| API
    Ext -->|"POST /api/whitelist & chrome.proxy"| API
    WinApps & LinuxApps & WiFiPAC & IOSApps & Ext -->|"Выборочный трафик (HTTP / TLS / SOCKS5)"| NFT
    GOST -->|"Запросы к целевым сервисам"| Target["OpenAI / Claude / Gemini / Copilot"]
```

---

## Ключевые возможности

### 1. Четыре клиентские платформы
* **Windows (Desktop App — `proxy-router-desktop/`)**: нативный клиент на **Tauri 2 + React 19 + Rust**. Две дизайн-темы (**Dark Monolith** с поддержкой Acrylic/Mica и 3D-планеткой + **Vela Cream** с 3D Clay-иконками и пастельными градиентами), 7 сменных иконок приложения/трея, перенос профилей через `.json` и ключи `pr://...`, автозапуск и системный трей.
* **iPhone / iOS (PWA — `proxy-router-pwa/`)**: мобильное Progressive Web App с установкой на экран «Домой» (`display: standalone`), iOS Safe Area, нижним Tab Bar и обеими темами (**Dark Monolith** и **Vela Cream**). Включает 1-клик авторизацию IP iPhone, синхронизацию доменов с VPS, **динамический PAC URL** для Wi-Fi, генератор подписок и QR-кодов для **Shadowrocket / Sing-box / Stash (Clash)** (работает и на LTE/5G), интеграцию с **Apple Shortcuts** для авто-вайтлиста при смене Wi-Fi ↔ LTE, генератор системных профилей **DoH DNS (`.mobileconfig`)** и импорт профилей из Desktop (`pr://...` / `.json`).
* **Linux (Omarchy Topbar Widget — `omarchy-widget/`)**: ультралегкий виджет верхней панели для дистрибутивов с Omarchy / Hyprland на базе Quickshell и QML, интерактивная 3D-планетка (Dot-Matrix Earth Sphere) и консольная утилита `proxy_router_ctl.py`.
* **Браузер (Chrome Extension — `chrome-ex/`)**: расширение **Manifest V3** для Chrome / Brave / Edge с выборочной маршрутизацией доменов через `chrome.proxy`, синхронизацией белого списка с GOST API, popup-переключателем и страницей настроек (сайты, whitelist, сервер).

### 2. Многопротокольный апстрим-прокси
Клиенты поддерживают мгновенное переключение между тремя протоколами проксирования:
* **HTTP CONNECT** (порт `3128`) — проверенный стандарт для маршрутизации трафика.
* **HTTPS / TLS CONNECT** (порт `8443`) — зашифрованный туннель между клиентом и вашим VPS. Скрывает SNI и заголовки от систем глубокого анализа пакетов (DPI/ТСПУ) провайдеров. Поддерживает самоподписанные сертификаты.
* **SOCKS5** (порт `1080`) — бинарный протокол с полной поддержкой RFC 1928, минимальным оверхедом и высокой пропускной способностью.

### 3. Локальный форвардер, PAC-сервер и серверные подписки
* **Windows / Linux**: локальный PAC-сервер (`127.0.0.1:8182/proxy.pac`) и асинхронный локальный Proxy Forwarder (`127.0.0.1:8183`).
* **iOS / VPS**: серверный API (`deploy-gost/index.js`) хранит изолированные правила для каждого токена (`data/rules/<sha256>.json`) и на лету отдаёт:
  * `GET /pac/:token.pac` — динамический PAC для Wi-Fi iPhone;
  * `GET /sub/clash/:token` — YAML-подписку для Stash / Clash;
  * `GET /sub/singbox/:token` — JSON-профиль для Sing-box;
  * `GET /sub/shadowrocket/:token` — `.conf` правила для Shadowrocket;
  * `GET /api/quick-whitelist?token=...` — 1-клик авторизацию IP для Apple Shortcuts;
  * `GET /api/dns-profile/{cloudflare|adguard|google|quad9}.mobileconfig` — профили DoH DNS для iOS;
  * `GET /api/my-ip` — определение реального IPv4 клиента (с поддержкой Cloudflare `CF-Connecting-IP`).

### 4. DNS-бенчмарк и мгновенное переключение (Windows)
* Встроенный тест задержки (ping/latency) до **8 ведущих защищенных DNS-провайдеров**: Cloudflare, Google DNS, Quad9, AdGuard DNS, OpenDNS, DNS.WATCH, CleanBrowsing, Control D.
* Применение выбранного DNS в 1 клик через `netsh` на активных сетевых адаптерах (Wi-Fi, Ethernet) с возможностью отката в DHCP.

### 5. Защита сервера: GOST v3 + nftables Stealth Whitelist
* **Потребление ОЗУ на сервере**: ~**15 МБ** (вместо 250–350 МБ у классического Squid).
* **Мгновенный вайтлист**: добавление IP-адреса клиента в хэш-таблицу ядра Linux `nftables` занимает **0.001 секунды** без перезагрузки служб и без обрыва активных соединений.
* **Режим невидимки (Stealth / DROP)**: неавторизованные запросы молча отбрасываются фаерволом на уровне сетевых пакетов. Для сканеров (Shodan, Censys) и ботов порты прокси выглядят полностью выключенными.
* **Telegram-бот**: привязанный бот позволяет добавлять IP-адрес со смартфона в 1 клик или через защищенную веб-страницу `/add-my-ip`.

### 6. Управление процессами и терминалами (Windows)
* **Проксирование приложений (.exe)**: запуск выбранных программ с изоляцией и мониторингом состояния в реальном времени.
* **Экспорт системных переменных окружения**: копирование команд настройки `HTTP_PROXY`, `HTTPS_PROXY` и `ALL_PROXY` для PowerShell, CMD, Bash, Zsh и WSL в один клик.

---

## Быстрый старт

### Windows: Установка готового приложения
1. Перейдите в раздел [Релизы (Releases)](https://github.com/D1verlin/ProxyRouterDesktop/releases).
2. Скачайте инсталлятор (`x64-setup.exe` или `x64_en-US.msi`) и установите приложение.
3. В разделе **Settings** укажите адрес сервера и токен авторизации (или импортируйте профиль `.json` / `pr://...`).

---

### iPhone / iOS: Установка PWA
1. Откройте **https://ppios.diverlin.ru** (или ваш собственный домен с `proxy-router-pwa`) в **Safari** на iPhone.
2. Нажмите **«Поделиться»** → **«На экран „Домой“»**.
3. В разделе **Настройки** введите Bearer-токен или импортируйте профиль из Windows-клиента (`pr://...` или `.json`).
4. Нажмите **«Авторизовать IP iPhone»** на Главной, а во вкладке **iOS** выберите нужный способ подключения:
   * **Wi-Fi PAC** — скопируйте PAC URL в *Настройки → Wi-Fi → (i) → Настройка прокси → Авто*.
   * **iOS-клиенты (LTE + Wi-Fi)** — импортируйте узел/подписку в Shadowrocket, Sing-box или Stash.
   * **Команды (Apple Shortcuts)** — настройте автоматизацию при смене Wi-Fi для фонового авто-вайтлиста.
   * **DoH DNS** — скачайте и установите `.mobileconfig` для системного шифрованного DNS.

#### Локальная сборка и деплой PWA (`proxy-router-pwa/`)
```bash
cd proxy-router-pwa
npm install
npm run dev          # Локальный dev-сервер (:5175)
npm run build        # Продакшн-сборка PWA (dist/ с sw.js и manifest.webmanifest)
npm run build:deploy # Сборка и копирование в deploy-gost/public/
```
При настроенном git remote `ppios` (bare-репозиторий с `post-receive` хуком + PM2 + Apache/HTTPS):
```bash
git push ppios main
```

---

### Chrome / Chromium: Установка расширения (`chrome-ex/`)
1. Откройте `chrome://extensions/` (или `edge://extensions/`, `brave://extensions/`).
2. Включите **«Режим разработчика» (Developer mode)** в правом верхнем углу.
3. Нажмите **«Загрузить распакованное расширение» (Load unpacked)** и выберите папку `chrome-ex/`.
4. Откройте настройки расширения, укажите адрес VPS API и Bearer-токен, затем включите прокси из popup-меню.

---

### Linux: Установка виджета Omarchy (Arch / Hyprland)

```bash
cd omarchy-widget
chmod +x install.sh
./install.sh
```

Управление через CLI (`proxy_router_ctl.py`) и Omarchy IPC:
```bash
python3 omarchy-widget/proxy_router_ctl.py status
python3 omarchy-widget/proxy_router_ctl.py list
python3 omarchy-widget/proxy_router_ctl.py enable groq
python3 omarchy-widget/proxy_router_ctl.py add-domain cursor.sh
python3 omarchy-widget/proxy_router_ctl.py connect
omarchy-shell proxy-router toggle
```
Конфигурационный файл для Linux: `~/.config/proxy-router/settings.json` (шаблон: `settings.example.json`).

---

## Деплой серверной части

Вся серверная инфраструктура упакована в папке [`deploy-gost/`](deploy-gost/README.md).

### Установка на Ubuntu / Debian за 1 минуту:
```bash
scp -r ./deploy-gost root@ВАШ_IP_СЕРВЕРА:/root/deploy-gost
ssh root@ВАШ_IP_СЕРВЕРА
cd /root/deploy-gost
chmod +x install.sh ip_manager.sh
./install.sh
```

Для HTTPS-доступа к iPhone PWA и API можно использовать:
* **Apache + Let's Encrypt (Certbot) + PM2** — проксирование `/api`, `/pac`, `/sub`, `/health` на порт PM2-приложения и раздача статики `proxy-router-pwa/dist`.
* **Caddy (авто-HTTPS)** — готовый шаблон [`deploy-gost/Caddyfile`](deploy-gost/Caddyfile).

> [!NOTE]
> Токены авторизации API хранятся в `/opt/proxy-whitelist-api/tokens.json` на сервере.

---

## Сборка Windows-клиента из исходников

### Требования к окружению
- **Node.js** ≥ 18
- **Rust & Cargo** ([rustup.rs](https://rustup.rs))
- **Visual Studio C++ Build Tools** (компоненты MSVC для Windows)

```bash
git clone https://github.com/D1verlin/ProxyRouterDesktop.git
cd ProxyRouterDesktop/proxy-router-desktop
npm install
npm run tauri dev    # Dev-режим
npm run tauri build  # Релизный инсталлятор (.exe / .msi)
```
Для автоматизированной подготовки релизов и тегов на Windows используется скрипт `release.ps1` в корне репозитория.

---

## Структура репозитория

```text
ProxyRouterDesktop/
├── .github/workflows/          # GitHub Actions CI/CD (автоматическая сборка релизов)
├── chrome-ex/                  # Расширение Chrome / Chromium (Manifest V3)
│   ├── manifest.json           # Манифест MV3 (chrome.proxy, storage, tabs)
│   ├── background.js           # Service Worker маршрутизации и синхронизации whitelist
│   ├── popup/                  # Всплывающее меню быстрого переключения
│   ├── options/                # Страница настроек (sites, whitelist, settings)
│   ├── shared/                 # Общие утилиты, пресеты и API-клиент
│   └── tests/                  # Тесты расширения
├── deploy-gost/                # Серверный стек: GOST v3 + nftables + API + PWA Backend + TG-бот
│   ├── gost.yaml               # Конфигурация портов GOST (HTTP :3128, TLS :8443, SOCKS5 :1080)
│   ├── nftables.conf           # Конфигурация ядра Linux со скрытым вайтлистом (Stealth DROP)
│   ├── ip_manager.sh           # Высокоскоростное управление хэш-сетом nftables (0.001s)
│   ├── index.js                # REST API (Whitelist, Per-Token Rules, Dynamic PAC, iOS Subs, DoH, PWA)
│   ├── Caddyfile               # Шаблон Caddy с автоматическим HTTPS (Let's Encrypt)
│   ├── install.sh              # Скрипт автоматического развертывания в 1 клик
│   ├── systemd/                # Юниты gost.service, whitelist-api.service, tg-bot.service
│   └── tg-bot/                 # Telegram-бот с веб-авторизацией /add-my-ip
├── omarchy-widget/             # Топбар-виджет для Omarchy Linux (Arch / Hyprland)
│   ├── BarWidget.qml           # Основной компонент виджета в статус-баре
│   ├── Panel.qml               # Всплывающее окно управления с 3D-планеткой
│   ├── PlanetView.qml          # Рендерер 3D Dot-Matrix сферы Земли
│   ├── proxy_router_ctl.py     # CLI-контроллер и бэкенд для виджета
│   ├── proxy_router_daemon.py  # Локальный форвардер и PAC демон для Linux
│   ├── manifest.json           # Манифест плагина для Omarchy
│   ├── install.sh              # Скрипт установки и регистрации в Omarchy
│   └── README.md               # Документация виджета
├── proxy-router-desktop/       # Windows-приложение (Tauri 2 + React 19 + Rust)
│   ├── src/                    # Интерфейс React (Dark Monolith & Vela, Dashboard, Sites, Apps, DNS, Settings)
│   ├── src-tauri/              # Нативный бэкенд на Rust (proxy.rs, dns.rs, WinInet, трей)
│   ├── sidecar/pac-server.js   # Локальный PAC-сервер
│   └── package.json            # Зависимости и скрипты сборки
├── proxy-router-pwa/           # iPhone / iOS PWA-приложение (Vite + React 19 + vite-plugin-pwa)
│   ├── src/components/         # BottomTabBar, MobileGlobe (3D Earth), VelaHeroMobile, ClayIcon, QrModal
│   ├── src/pages/              # Dashboard, Sites, IosConnect (PAC/Apps/Shortcuts/DoH), Whitelist, Settings, ActivityLog
│   ├── src/services/api.js     # Клиент VPS API и генераторы ссылок iOS-подписок
│   ├── src/store/              # Состояние, синхронизация с VPS, импорт профилей (pr:// и JSON)
│   ├── public/                 # Иконки PWA (apple-touch-icon, 192/512, logo.svg)
│   └── vite.config.js          # Конфигурация Vite + Workbox Service Worker
├── server/                     # Устаревший серверный стек на базе Squid (архив)
├── release.ps1                 # PowerShell-скрипт автоматизации релизов
├── settings.example.json       # Шаблон конфигурации для Linux/клиентов
├── SETUP_GUIDE.md              # Подробное руководство по настройке
└── README.md                   # Главная документация проекта
```

---

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
