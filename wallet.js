/* Starlify Wallet — некастодиальный TON-кошелёк.
   Секретная фраза шифруется ПИН-кодом (PBKDF2 + AES-GCM) и хранится только в этом браузере.
   Ключи и фраза никуда не отправляются. Публичный адрес сообщается боту Starlify для проверки блокировки. */
(() => {
'use strict';
/* Telegram передаёт данные Mini App в hash при запуске: запоминаем их до того, как hash изменится */
const TG_INIT = (() => {
  try {
    const d = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
    if (d) sessionStorage.setItem('vxw-tg', d);
    return d || sessionStorage.getItem('vxw-tg') || '';
  } catch (e) { return ''; }
})();
/* короткая метка устройства для журнала входов в админке (ОС · браузер) */
/* валюта для пересчёта: выбирается в настройках. В коде курс по-прежнему называется rate.uah */
const FIATS = { UAH: '₴', EUR: '€', PLN: 'zł', KZT: '₸', RUB: '₽', GBP: '£', CHF: '₣', CZK: 'Kč', SEK: 'SEK', NOK: 'NOK', DKK: 'DKK', HUF: 'Ft', RON: 'lei', BGN: 'лв', MDL: 'MDL', BYN: 'Br', GEL: '₾', AMD: '֏', AZN: '₼', UZS: 'UZS', KGS: 'KGS', TRY: '₺', ILS: '₪', AED: 'AED', INR: '₹', CNY: 'CN¥', JPY: '¥', KRW: '₩', THB: '฿', CAD: 'C$', AUD: 'A$', BRL: 'R$' };
const FC = (() => { try { const c = localStorage.getItem('vxw-fiat'); return FIATS[c] ? c : 'UAH'; } catch (e) { return 'UAH'; } })();
const SIGN = FIATS[FC];
const DEVICE = (() => {
  try {
    const ua = navigator.userAgent;
    const os = /Android/i.test(ua) ? 'Android' : /iPhone/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad'
      : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'устройство';
    const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
      : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    return (TG_INIT ? 'Telegram · ' : '') + os + (br ? ' · ' + br : '');
  } catch (e) { return ''; }
})().slice(0, 48);
/* чтобы кошелёк не стирался при закрытии приложения: просим браузер хранить данные постоянно.
   Работает и в установленном приложении (PWA/APK), и в расширении, и в обычном браузере. */
try {
  if (navigator.storage && navigator.storage.persist)
    navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => {});
} catch (e) {}
const TW = window.TonWeb, MN = TW && TW.mnemonic;
const app = document.getElementById('app');
const APP_VER = '2.3';
/* ---------- язык интерфейса (RU по умолчанию / EN) ----------
   Перевод — отдельный слой поверх готового интерфейса: логику и работу с ключами не трогает.
   При сбое просто остаётся русский. Переключение — в настройках (с перезагрузкой страницы). */
function lang() { try { const l = localStorage.getItem('vxw-lang'); if (l === 'ru' || l === 'en') return l; } catch (e) {} return (navigator.language || '').toLowerCase().startsWith('ru') ? 'ru' : 'en'; }
function numLocale() { return lang() === 'en' ? 'en-US' : 'ru'; }
const I18N = {
  "Сжечь": "Burn",
  "Сжечь токен": "Burn token",
  "Скрыть с главной": "Hide from home",
  "Показать на главной": "Show on home",
  "Токен скрыт. Вернуть: «Управление» на главной": "Token hidden. Bring it back via “Manage” on home",
  "Токен снова на главной": "Token is back on home",
  "Тикер": "Ticker",
  "Знаков после запятой": "Decimals",
  "Проверенный": "Verified",
  "Не проверен": "Not verified",
  "Всего выпущено": "Total supply",
  "Держателей": "Holders",
  "Можно довыпускать": "Mintable",
  "Да": "Yes",
  "Нет": "No",
  "Сожжённые токены уничтожаются навсегда, вернуть их нельзя.": "Burned tokens are destroyed forever and cannot be restored.",
  "Сколько сжечь": "Amount to burn",
  "Дальше": "Next",
  "Проверь сумму": "Check the amount",
  "Столько токенов нет": "You do not have that many tokens",
  "Токен": "Token",
  "Баланс": "Balance",
  "Будет сожжено": "Will be burned",
  "Это навсегда. Потом подтверди в боте и введи ПИН-код.": "This is permanent. Next, confirm in the bot and enter your PIN.",
  "Это навсегда. Потом введи ПИН-код.": "This is permanent. Next, enter your PIN.",
  "Это навсегда.": "This is permanent.",
  "Потом подтверди в боте и введи ПИН-код.": "Next, confirm in the bot and enter your PIN.",
  "Потом введи ПИН-код.": "Next, enter your PIN.",
  "Жду кнопку в чате с ботом…": "Waiting for the button in the bot chat…",
  "Сжигаю…": "Burning…",
  "Жду подтверждения сети, не отправляй повторно": "Waiting for the network, do not send again",
  "Сожжено": "Burned",
  "Не сожжено": "Not burned",
  "Пока не подтверждено": "Not confirmed yet",
  "Готово": "Done",
  "Не получилось": "Failed",
  "Контракт отклонил сжигание. Токены остались на месте, списана только комиссия.": "The contract rejected the burn. Tokens are untouched, only the fee was charged.",
  "Сеть не показала сжигание. Проверь историю и баланс, прежде чем пробовать снова.": "The network has not shown the burn. Check history and balance before retrying.",
  "Связь прервалась. Проверь историю и баланс, прежде чем пробовать снова.": "Connection lost. Check history and balance before retrying.",
  "Не получилось проверить контракт, попробуй позже": "Could not check the contract, try later",
  "Этот токен не даёт себя сжечь: контракт отклоняет операцию. Ничего не отправлено.": "This token cannot be burned: the contract rejects it. Nothing was sent.",
  "Сжигание отменено в Telegram": "Burn cancelled in Telegram",
  "Нет подтверждения в Telegram, начни заново": "No confirmation in Telegram, start over",
  "GRAM, USDT и токены этой сети": "GRAM, USDT and tokens of this network",
  "Проверьте сеть": "Check the network",
  "Понятно": "Got it",
  "Отправляйте на этот адрес только": "Send to this address only",
  "в сети": "on the network",
  "Другая монета или сеть: деньги могут пропасть навсегда.": "A different coin or network: the money may be lost forever.",
  "Мой": "Mine",
  "Обзор": "Overview",
  "Капитализация": "Market cap",
  "Общее предложение": "Total supply",
  "Объём в обращении": "Circulating supply",
  "Объём за 24 ч": "24h volume",
  "Данные:": "Data:",
  "Этот кошелёк заблокирован администрацией Starlify. Деньги остаются твоими: их можно вывести через любой TON-кошелёк по секретной фразе": "This wallet is blocked by Starlify. The money is still yours: you can move it with any TON wallet using your secret phrase",
  "Кошелёк ставится как обычное приложение: своя иконка, отдельное окно, без адресной строки. Скачивать ничего не нужно.": "The wallet installs like a regular app: its own icon and window, no address bar. Nothing to download.",
  "Открой сайт в Safari → кнопка «Поделиться» □↑ → «На экран „Домой“»": "Open the site in Safari → Share □↑ → “Add to Home Screen”",
  "Chrome → меню ⋮ → «Установить приложение» (или «Добавить на главный экран»)": "Chrome → menu ⋮ → “Install app” (or “Add to Home screen”)",
  "Chrome или Edge → значок ⊕ справа в адресной строке, или меню ⋮ → «Установить Starlify Wallet»": "Chrome or Edge → the ⊕ icon in the address bar, or menu ⋮ → “Install Starlify Wallet”",
  "Кошелёк в приложении тот же, что и в браузере на этом устройстве: ничего переносить не нужно.": "The app uses the same wallet as the browser on this device: nothing to move.",
  "Gram — это родная монета блокчейна The Open Network, связанного с Telegram. Ею платят комиссии сети.": "Gram is the native coin of The Open Network blockchain, linked to Telegram. It pays network fees.",
  "USDT — стейблкоин компании Tether, его цена привязана к доллару США.": "USDT is a stablecoin by Tether, pegged to the US dollar.",
  "Адрес TRON считается из твоей секретной фразы, ничего нового запоминать не нужно. Ключи по-прежнему только у тебя. Нужен один раз ПИН-код, чтобы показать адрес: дальше он считается сам при каждом входе.": "The TRON address is derived from your secret phrase, there is nothing new to remember. The keys stay with you. Enter your PIN once to show the address; after that it is derived at every sign-in.",
  "Подключи приложение к боту, чтобы видеть свой профиль и проекты. Секретная фраза и ключи никуда не передаются.": "Connect the app to the bot to see your profile and projects. Your secret phrase and keys are never sent.",
  "API-ключ и команда настраиваются только в кошельке, открытом из бота в Telegram.": "API keys and the team are managed only in the wallet opened from the Telegram bot.",
  "Отправь этот код боту @StarlifyWalletBot или нажми «Открыть бота», затем «Это я»:": "Send this code to @StarlifyWalletBot or press “Open the bot”, then “It’s me”:",
  "Отключить приложение": "Disconnect the app",
  "Подключи приложение к боту заново": "Connect the app to the bot again",
  "Нет доступа к камере. Разреши доступ или выбери картинку из галереи.": "No camera access. Allow it or pick a picture from the gallery.",
  "На картинке не нашлось QR-кода. Выбери другую.": "No QR code in this picture. Pick another one.",
  "Не получилось открыть картинку.": "Could not open the picture.",
  "Не получилось включить уведомления": "Could not turn notifications on",
  "Нет связи: показаны прошлые данные": "Offline: showing earlier data",
  "Это кошелёк только для просмотра: ключей здесь нет": "This is a watch-only wallet: there are no keys here",
  "В QR просят токен, которого у тебя нет": "The QR asks for a token you do not have",
  "На этой сети нечего отправить: баланс пуст или адреса сетей ещё не созданы.": "Nothing to send on this network: the balance is empty or network addresses are not created yet.",
  "Отсканируйте QR-код": "Scan a QR code",
  "Выбрать из галереи": "Choose from gallery",
  "Разрешить камеру": "Allow camera",
  "Уведомления включены": "Notifications on",
  "Уведомления выключены": "Notifications off",
  "Этот кошелёк уже добавлен": "This wallet is already added",
  "Имя не найдено": "Name not found",
  "Баланс по сетям": "Balance by network",
  "Этот QR-код не поддерживается": "This QR code is not supported",
  "Секретная фраза у меня записана. Без неё кошелёк не вернуть.": "I have my secret phrase written down. Without it the wallet is gone.",
  "Управление": "Manage",
  "Отправлять можно во всех этих сетях.": "You can send on all of these networks.",
  "Адрес или имя": "Address or name",
  "Обмен в других сетях": "Swap on other networks",
  "Сервис предоставлен": "Service provided by",
  "Условия": "Terms",
  "Политика": "Privacy",
  "Не удалось загрузить": "Could not load",
  "Повторить": "Retry",
  "1Д": "1D",
  "7Д": "7D",
  "1М": "1M",
  "1Г": "1Y",
  "Ваш баланс": "Your balance",
  "Стейкинг TON": "TON staking",
  "Стейкинг GRAM": "GRAM staking",
  "История транзакций": "Transaction history",
  "Смотреть все": "View all",
  "О токене": "About the token",
  "Ссылки": "Links",
  "сайт": "website",
  "документация": "docs",
  "Не удалось загрузить операции.": "Could not load transactions.",
  "Открыть в обозревателе": "Open in explorer",
  "Открыть TRON": "Open TRON",
  "Выберите сеть": "Choose a network",
  "Кастомизировать": "Customize",
  "Уведомления": "Notifications",
  "Кошелёк и адреса": "Wallet and addresses",
  "Версия кошелька": "Wallet version",
  "Справка": "Help",
  "Поддержка": "Support",
  "Скачать приложения": "Get the apps",
  "Политика конфиденциальности": "Privacy policy",
  "Условия использования": "Terms of use",
  "Кошелёк всегда можно разблокировать ПИН-кодом.": "You can always unlock the wallet with your PIN.",
  "Через это время без действий кошелёк заблокируется.": "The wallet locks after this much inactivity.",
  "Подозрительные токены и операции не показываются.": "Suspicious tokens and transactions are hidden.",
  "Уведомления о входящих": "Incoming alerts",
  "Сообщать, когда на кошелёк пришли деньги.": "Tell me when money arrives.",
  "Звук при отправке и получении.": "Sound on send and receive.",
  "Основная валюта": "Main currency",
  "Украинская гривна": "Ukrainian hryvnia",
  "Евро": "Euro",
  "Польский злотый": "Polish zloty",
  "Казахстанский тенге": "Kazakhstani tenge",
  "Российский рубль": "Russian ruble",
  "Британский фунт": "British pound",
  "Швейцарский франк": "Swiss franc",
  "Чешская крона": "Czech koruna",
  "Шведская крона": "Swedish krona",
  "Норвежская крона": "Norwegian krone",
  "Датская крона": "Danish krone",
  "Венгерский форинт": "Hungarian forint",
  "Румынский лей": "Romanian leu",
  "Болгарский лев": "Bulgarian lev",
  "Молдавский лей": "Moldovan leu",
  "Белорусский рубль": "Belarusian ruble",
  "Грузинский лари": "Georgian lari",
  "Армянский драм": "Armenian dram",
  "Азербайджанский манат": "Azerbaijani manat",
  "Узбекский сум": "Uzbek som",
  "Киргизский сом": "Kyrgyz som",
  "Турецкая лира": "Turkish lira",
  "Израильский шекель": "Israeli shekel",
  "Дирхам ОАЭ": "UAE dirham",
  "Индийская рупия": "Indian rupee",
  "Китайский юань": "Chinese yuan",
  "Японская иена": "Japanese yen",
  "Южнокорейская вона": "South Korean won",
  "Тайский бат": "Thai baht",
  "Канадский доллар": "Canadian dollar",
  "Австралийский доллар": "Australian dollar",
  "Бразильский реал": "Brazilian real",
  "Системный": "System",
  "Английский": "English",
  "Русский": "Russian",
  "Цветовая схема": "Color scheme",
  "Системное": "System",
  "Новогоднее": "Winter",
  "Тёмное": "Dark",
  "Светлое": "Light",
  "Главный экран": "Home screen",
  "Все активы": "All assets",
  "Закреплённые": "Pinned",
  "Вручную": "Manual",
  "Создайте резервную копию своего кошелька вручную, записав секретную фразу.": "Back up your wallet by writing down the secret phrase.",
  "Проверка безопасности": "Security check",
  "Никогда не делитесь секретной фразой ни с кем.": "Never share your secret phrase with anyone.",
  "Если у кого-то есть ваша секретная фраза, он сможет получить доступ к кошельку и вывести средства.": "Anyone with your secret phrase can access the wallet and take the funds.",
  "Поддержка Starlify никогда не попросит вашу секретную фразу.": "Starlify support will never ask for your secret phrase.",
  "Я понимаю, что передача секретной фразы может привести к": "I understand that sharing my secret phrase may lead to",
  "безвозвратной потере средств.": "permanent loss of funds.",
  "Ваша секретная фраза": "Your secret phrase",
  "Запишите эти слова с их номерами и сохраните в надёжном месте. Никому их не отправляйте.": "Write these words down with their numbers and keep them safe. Never send them to anyone.",
  "Проверить резервную копию": "Verify backup",
  "Резервная копия сделана": "Backup done",
  "Добавить кошелёк": "Add wallet",
  "Новый кошелёк": "New wallet",
  "Создать новую секретную фразу": "Create a new secret phrase",
  "У меня уже есть": "I already have one",
  "Войти по секретной фразе": "Sign in with a secret phrase",
  "Создать новую фразу из 24 слов": "Create a new 24-word phrase",
  "Существующий кошелёк": "Existing wallet",
  "Импорт по секретной фразе из Tonkeeper, MyTonWallet и других": "Import a secret phrase from Tonkeeper, MyTonWallet and others",
  "Кастомизируйте свой кошелёк": "Customize your wallet",
  "Имя и значок кошелька хранятся только на этом устройстве.": "The name and icon are stored only on this device.",
  "Имя кошелька": "Wallet name",
  "Значок": "Icon",
  "Проекты и балансы открываются в кошельке внутри Telegram: так мы знаем, что это ты.": "Projects and balances open in the wallet inside Telegram: that is how we know it is you.",
  "Открыть бота": "Open the bot",
  "Адрес получателя (T…)": "Recipient address (T…)",
  "Макс": "Max",
  "Баланс загружается…": "Loading balance…",
  "Выбери слова под этими номерами.": "Pick the words with these numbers.",
  "Установить приложение": "Install the app",
  "Доступ ограничен": "Access restricted",
  "Обмен между сетями": "Cross-network swap",
  "Всё": "All",
  "Показать или скрыть": "Show or hide",
  "Закрепить": "Pin",
  "Открепить": "Unpin",
  'Назад': 'Back', 'Закрыть': 'Close', 'Настройки': 'Settings', 'Кошелёк': 'Wallet', 'Кошельки': 'Wallets',
  'Активы': 'Assets', 'История': 'History', 'Операции': 'Transactions', 'Операций с TON пока нет': 'No TON transactions yet',
  'Отправить': 'Send', 'Получить': 'Receive', 'Обмен': 'Swap', 'Обменять': 'Swap', 'Обновить': 'Refresh',
  'Копировать': 'Copy', 'Вставить': 'Paste', 'Изменить': 'Edit', 'Продолжить': 'Continue', 'Проверить': 'Check',
  'Проверка': 'Verification', 'Удалить': 'Delete', 'Стереть': 'Erase', 'Сумма': 'Amount', 'Адрес': 'Address',
  'Валюта': 'Currency', 'Комментарий': 'Comment', 'Кому': 'To', 'Комиссия сети': 'Network fee', 'Всего спишется': 'Total charged',
  'Отправляешь': 'You send', 'Получатель получит': 'The recipient gets', 'считаю…': 'calculating…', 'Загружаю…': 'Loading…',
  'Ищу кошелёк…': 'Looking for wallet…', 'МАКС': 'MAX', 'Скопировать слова': 'Copy words', 'Валюта': 'Currency', 'Запросить сумму (необязательно)': 'Request amount (optional)', 'Сюда приходят TON, USDT и любые токены сети TON': 'Receives TON, USDT and any TON tokens', 'Отправить нескольким': 'Send to several', 'Нескольким': 'Multi-send', 'Адрес UQ… или EQ…': 'Address UQ… or EQ…', 'Сумма в TON': 'Amount in TON', 'Добавить получателя': 'Add recipient', 'Комментарий для всех': 'Comment for all', 'Итого без комиссии': 'Total without fee', 'Адреса проверены полностью': 'Addresses fully checked', 'Да, отправить почти весь баланс': 'Yes, send almost everything', 'Кошелёк активирован': 'Wallet activated', 'Отправлено': 'Sent', 'Скрыть скам': 'Hide scam', 'Скам': 'Scam', 'Вызов контракта': 'Contract call', 'Получено NFT': 'NFT received', 'Отправлено NFT': 'NFT sent', 'Подтвердить действие': 'Confirm action', 'Весь баланс': 'Whole balance', 'Комиссия': 'Fee', 'Получатель': 'Recipient', 'Версия ${APP_VER} · Starlify Wallet': 'Version 1.5 · Starlify Wallet', 'Пока нет операций. Нажми «Получить», чтобы пополнить кошелёк': 'No transactions yet. Tap “Receive” to top up your wallet', 'NFT пока нет': 'No NFTs yet', 'Версия 1.0 · Starlify Wallet': 'Version 1.0 · Starlify Wallet', 'UQ…, EQ… или имя.ton': 'UQ…, EQ… or name.ton', 'Отдаёшь': 'You send', '1 tsTON стоит дороже 1 TON, поэтому монет выходит меньше, а сумма в деньгах та же. Цена tsTON растёт за счёт наград.': '1 tsTON costs more than 1 TON, so you get fewer coins worth the same money. The tsTON price grows with rewards.', 'Ставка Tonstakers меняется, доход не гарантирован. Комиссии обмена не учтены.': 'The Tonstakers rate changes and income is not guaranteed. Swap fees are not included.', 'Какой NFT отправить': 'Which NFT to send', 'На этом кошельке нет NFT': 'This wallet has no NFTs', 'Создать новый кошелёк': 'Create new wallet', 'Добавить по секретной фразе': 'Add with recovery phrase', 'Название': 'Name', 'Стикер': 'Sticker', 'Аа': 'Aa', 'Цвет': 'Color', 'Сохранить': 'Save', 'Забыл(а) ПИН-код': 'Forgot PIN', '☆ В избранное': '☆ Add to favorites', '★ В избранном': '★ In favorites', 'Имя получателя': 'Recipient name', 'В этом QR нет адреса TON': 'No TON address in this QR', 'Поставить фото': 'Add photo', 'Сменить фото': 'Change photo', 'Убрать': 'Remove', 'Пополнить': 'Deposit', 'Обменять': 'Swap', 'Крипта': 'Crypto', 'Коллекции ›': 'Collections ›', 'Сменить ПИН-код': 'Change PIN', 'Старый ПИН-код': 'Current PIN', 'Введи текущий код': 'Enter your current PIN', 'Новый ПИН-код': 'New PIN', '6 цифр': '6 digits', 'ПИН-код изменён': 'PIN changed', 'Не получилось сменить ПИН-код': 'Could not change PIN', 'Поделиться': 'Share', 'Введи те же 6 цифр ещё раз.': 'Enter the same 6 digits again.', '6 цифр. Нужен, чтобы открыть кошелёк и подтвердить перевод.': '6 digits. Needed to open the wallet and confirm a transfer.', 'Здесь появятся твои картинки, подарки и юзернеймы': 'Your pictures, gifts and usernames will show up here', 'Получить NFT': 'Receive NFT', 'Мои данные': 'My data', 'Настройки приложения': 'App settings', 'Заблокировать': 'Lock', 'Удалить кошелёк': 'Remove wallet', 'За неделю': 'Per week', 'За месяц': 'Per month', 'За год': 'Per year', 'Это в TON, если вывести сейчас': 'In TON if withdrawn now', 'Курс TON': 'TON price', 'День': 'Day', 'Неделя': 'Week', 'Месяц': 'Month', 'Год': 'Year', 'Заблокировать кошелёк': 'Lock wallet', 'Безопасность': 'Security', 'Приложение': 'App', 'По стоимости это': 'Worth about', 'Ещё': 'More', 'Все ›': 'All ›', 'Стейкинг': 'Staking', 'Застейкать': 'Stake', 'Вывести': 'Withdraw', 'Вывод из стейкинга': 'Unstake', 'Пока нет операций': 'No transactions yet', 'Стейкинг TON (обмен на tsTON)': 'Stake TON (swap to tsTON)', 'Вход по отпечатку': 'Fingerprint unlock', 'Уведомления о поступлениях': 'Incoming alerts', 'Войти по отпечатку': 'Use fingerprint', 'Включить отпечаток': 'Enable fingerprint', 'Отпечаток включён': 'Fingerprint enabled', 'Не получилось включить отпечаток': 'Could not enable fingerprint', 'Адрес похож на знакомый, но это другой.': 'This address looks like a known one but is different.', 'Адрес проверен полностью': 'I checked the full address', 'За месяц пришло': 'Received this month', 'Ушло': 'Sent', 'Поиск: имя, адрес, сумма, комментарий': 'Search: name, address, amount, comment', 'Все': 'All', 'Таких операций нет': 'No such transactions', 'После перевода на кошельке ничего не останется.': 'Nothing will be left in the wallet.', 'Да, отправить всё': 'Yes, send everything', 'Сайт списывает почти весь баланс TON.': 'This site takes almost your whole TON balance.', 'Подтверждай, только если доверяешь ему.': 'Confirm only if you trust it.', 'Да, понимаю': 'Yes, I understand', 'всё': 'all', 'весь баланс': 'whole balance',
  'Адресная книга': 'Address book', 'Авто-блокировка': 'Auto-lock', 'Оформление': 'Appearance', 'Язык': 'Language',
  'Стандартное': 'Standard', 'Серое': 'Gray', 'Скрывать скам': 'Hide scam', 'Скрыть нулевые': 'Hide zero', 'Показать нулевые': 'Show zero',
  'Скрыть баланс': 'Hide balance', 'Показать баланс': 'Show balance', 'Показать секретную фразу': 'Show recovery phrase',
  'Удалить кошелёк с устройства': 'Remove wallet from device', 'Удалить кошелёк': 'Remove wallet',
  'Создать кошелёк': 'Create wallet', 'Купить звёзды': 'Buy Stars', 'Звёзды прямо в приложении': 'Stars right in the app', 'Купить в боте @StarlifyShopBot ›': 'Buy in the @StarlifyShopBot bot ›', 'Откроется бот @StarlifyShopBot': 'Opens the @StarlifyShopBot bot', 'У меня уже есть кошелёк': 'I already have a wallet', 'Импорт кошелька': 'Import wallet',
  'Секретная фраза': 'Recovery phrase', 'Показать слова': 'Show words', 'Скопировать фразу': 'Copy phrase',
  'Я записал(а) все 24 слова': 'I wrote down all 24 words', 'К словам': 'Back to words',
  'Подключить сайт': 'Connect site', 'Подключённые сайты': 'Connected sites', 'Пока ни одного сайта': 'No sites yet',
  'Ссылка подключения': 'Connection link', 'Сканировать QR-код': 'Scan QR code', 'Сканировать QR': 'Scan QR',
  'Наведи камеру на QR-код подключения на сайте': 'Point the camera at the connection QR code on the site',
  'Это тестовый счёт. Переключи кошелёк в тестовую сеть в настройках и открой ссылку снова': 'This is a test invoice. Switch the wallet to testnet in settings and open the link again',
  'Загружаю счёт…': 'Loading invoice…', 'Счёт уже оплачен': 'Invoice already paid', 'Срок счёта истёк': 'Invoice expired', 'Платёж уже отправлен': 'Payment already sent', 'Подтверждение сети занимает до минуты': 'Network confirmation takes up to a minute', 'Счёт Starlify Pay': 'Starlify Pay invoice', 'Продавец': 'Seller', 'Кому': 'To', 'Комиссия сервиса (входит в сумму)': 'Service fee (included)', 'На комиссию сети': 'Network fee', 'Подтверди оплату': 'Confirm payment', 'Оплата отправлена': 'Payment sent', 'Продавец получит подтверждение примерно через минуту': 'The seller will get confirmation in about a minute', 'Не удалось открыть счёт. Проверь интернет и попробуй ещё раз': 'Could not open the invoice. Check your connection and try again', 'Счета оплачиваются только в основной сети': 'Invoices are paid on mainnet only', 'Не хватает TON на комиссию сети': 'Not enough TON for the network fee',
  'Подключить': 'Connect', 'Подтверждение': 'Confirmation', 'Сайт': 'Site', 'Сайт увидит': 'The site will see',
  'адрес и баланс': 'address and balance', 'подпись «я владелец адреса»': 'signature “I own this address”',
  'хочет подключиться к кошельку': 'wants to connect to your wallet', 'Открыть': 'Open', 'Поменять местами': 'Swap sides',
  'Получаешь': 'You get', 'Получено': 'Received', 'Твой TON.': 'Your TON.', 'Твои ключи.': 'Your keys.',
  'Ключи у тебя': 'You hold the keys', 'TON, USDT и NFT': 'TON, USDT and NFT', 'Все активы сети TON в одном месте': 'All TON assets in one place',
  'Комиссия от 0,0005 TON': 'Fee from 0.0005 TON', 'Только плата сети, без наценки': 'Network fee only, no markup',
  'Ключи хранятся только на твоём устройстве, мы их не видим': 'Keys are stored only on your device, we never see them',
  '24 слова шифруются ПИН-кодом на устройстве': '24 words encrypted with a PIN on your device',
  'Проверенный токен': 'Verified token', 'Забыл(а) пароль': 'Forgot password', 'С возвращением': 'Welcome back',
  'Введи ПИН-код': 'Enter PIN', 'Пароль': 'Password', 'Чтобы показать секретную фразу': 'To show the recovery phrase',
  'Введи старый пароль один раз. После этого вход будет по ПИН-коду из 6 цифр.': 'Enter your old password once. After that you will sign in with a 6-digit PIN.',
  'Повтори ПИН-код': 'Repeat PIN', 'Введи те же 4 цифры ещё раз.': 'Enter the same 4 digits again.',
  'Войти по отпечатку': 'Sign in with fingerprint', 'Вход по отпечатку / Face ID': 'Fingerprint / Face ID sign-in',
  'Вход по отпечатку включён': 'Fingerprint sign-in enabled', 'Вход по отпечатку выключен': 'Fingerprint sign-in disabled',
  'Это устройство не поддерживает вход по отпечатку': 'This device does not support fingerprint sign-in',
  'Не удалось. Введи ПИН-код': 'Did not work. Enter your PIN', 'Подтверди ПИН-код': 'Confirm your PIN',
  'Чтобы включить вход по отпечатку': 'To enable fingerprint sign-in', 'Неверный ПИН-код': 'Wrong PIN',
  '4 цифры. Нужен, чтобы открыть кошелёк и подтвердить перевод.': '4 digits. Needed to open the wallet and confirm a transfer.',
  'Новый кошелёк будет защищён тем же ПИН-кодом': 'The new wallet will be protected by the same PIN',
  'Придумай ПИН-код': 'Create a PIN', 'Теперь вход по ПИН-коду': 'Now you sign in with a PIN',
  'Подтверди перевод': 'Confirm transfer', 'Подтверди обмен': 'Confirm swap', 'Подтверди отправку NFT': 'Confirm NFT transfer',
  'Подтверди подключение': 'Confirm connection', 'Подтверди транзакцию': 'Confirm transaction', 'Отправить NFT': 'Send NFT',
  'Без коллекции': 'No collection', 'Скопировать адрес': 'Copy address',
  'Отсканируй QR в другом кошельке или отправь адрес. Сюда приходят TON, USDT и любые токены сети TON': 'Scan the QR in another wallet or share the address. TON, USDT and any TON tokens can be received here',
  'Имена и адреса хранятся только на этом устройстве.': 'Names and addresses are stored only on this device.',
  'Пока пусто. Сохрани получателя на экране подтверждения перевода.': 'Empty for now. Save a recipient on the transfer confirmation screen.',
  '☆ Сохранить получателя': '☆ Save recipient', 'Сохранить в книгу': 'Save to book', 'Имя получателя': 'Recipient name',
  'Сохранено в адресной книге': 'Saved to address book', 'Введи название': 'Enter a name',
  'Осторожно: адрес помечен как мошеннический.': 'Warning: this address is flagged as a scam.',
  'Отправляй, только если точно знаешь получателя — вернуть перевод будет нельзя.': 'Send only if you are sure of the recipient — the transfer cannot be reversed.',
  'Переводы в блокчейне': 'Blockchain transfers', 'нельзя отменить': 'cannot be undone', '. Проверь адрес ещё раз.': '. Double-check the address.',
  'Это 24 слова, которые и есть твой кошелёк. Запиши их на бумагу по порядку и храни в надёжном месте.': 'These 24 words are your wallet. Write them on paper in order and keep them safe.',
  'Никому не показывай эти слова.': 'Never show these words to anyone.',
  'Кто знает фразу, тот владеет деньгами. Если потеряешь фразу, восстановить кошелёк не сможет никто.': 'Whoever knows the phrase owns the funds. If you lose it, no one can recover the wallet.',
  'Введи слова под этими номерами, чтобы убедиться, что фраза записана верно.': 'Enter the words at these numbers to confirm the phrase is written correctly.',
  'Введи 24 слова секретной фразы через пробел. Фраза останется только в этом браузере.': 'Enter the 24-word recovery phrase separated by spaces. The phrase stays only in this browser.',
  'Подходят кошельки Tonkeeper, MyTonWallet, Tonhub и других: новые W5 и старые v4R2, v3R2. Версия определится сама по балансу.': 'Works with Tonkeeper, MyTonWallet, Tonhub and others: new W5 and old v4R2, v3R2. The version is detected automatically from the balance.',
  'Кошелёк исчезнет только из этого браузера, деньги останутся в блокчейне. Вернуть его можно по': 'The wallet disappears only from this browser; the funds stay on the blockchain. You can restore it with the',
  'секретной фразе': 'recovery phrase', '. Без фразы доступ к деньгам будет потерян навсегда.': '. Without the phrase, access to the funds is lost forever.',
  'Напиши «удалить», чтобы подтвердить': 'Type “delete” to confirm', 'Напиши «удалить»': 'Type “delete”',
  'На сайте: «Connect Wallet» → Tonkeeper → под QR-кодом «Copy link». Или отсканируй QR-код камерой.': 'On the site: “Connect Wallet” → Tonkeeper → “Copy link” under the QR code. Or scan the QR code with the camera.',
  'На сайте нажми «Connect Wallet», выбери Tonkeeper и скопируй ссылку под QR-кодом. Потом вставь её здесь': 'On the site tap “Connect Wallet”, choose Tonkeeper and copy the link under the QR code, then paste it here',
  'не получит': 'will not receive',
  'секретную фразу и не сможет списать деньги без твоего подтверждения. Подключай только сайты, которым доверяешь': 'your recovery phrase and cannot move funds without your confirmation. Only connect sites you trust',
  'Неверный адрес': 'Invalid address', 'Неверный адрес. Проверь, что это адрес в сети TON': 'Invalid address. Make sure it is a TON address',
  'Это адрес тестовой сети': 'This is a testnet address', 'Это твой собственный адрес': 'This is your own address',
  'Введи сумму': 'Enter an amount', 'Недостаточно TON': 'Not enough TON', 'Кошелёк заблокирован': 'Wallet locked',
  'Кошелёк добавлен': 'Wallet added', 'Кошелёк удалён': 'Wallet removed', 'ПИН-код установлен': 'PIN set', 'Отклонено': 'Rejected',
  'Сайт отключён': 'Site disconnected', 'Приложение установлено': 'App installed',
  'Браузер не дал прочитать буфер. Вставь вручную': 'The browser did not allow reading the clipboard. Paste manually',
  'Нет доступа к камере. Разреши доступ или вставь ссылку вручную': 'No camera access. Allow access or paste the link manually',
  'Сканер недоступен. Вставь ссылку вручную': 'Scanner unavailable. Paste the link manually',
  'Обмен этой пары сейчас недоступен': 'Swapping this pair is unavailable right now',
  'Слишком сильное влияние на цену: уменьши сумму': 'Price impact too high: reduce the amount',
  'С учётом комиссии не хватает TON. Уменьши сумму или нажми «всё».': 'Not enough TON including the fee. Reduce the amount or tap “all”.',
  'Сайт прислал некорректный запрос': 'The site sent an invalid request',
  'Слова не совпадают. Проверь, что записал(а) фразу правильно.': 'The words do not match. Check that you wrote the phrase correctly.',
  'Фраза не подходит. Проверь слова и их порядок.': 'The phrase is invalid. Check the words and their order.',
  'Неверный пароль.': 'Wrong password.', 'не удалось рассчитать': 'could not calculate',
  'не удалось рассчитать, будет списана только плата сети': 'could not calculate; only the network fee will be charged',
  'Не удалось загрузить, попробуй ещё раз': 'Could not load, try again', 'тестовые TON, без стоимости': 'testnet TON, no value',
  'только что': 'just now', 'UQ… или EQ…': 'UQ… or EQ…', 'UQ…, EQ… или имя.ton': 'UQ…, EQ… or name.ton', 'например 5': 'e.g. 5', 'Например, Биржа': 'e.g. Exchange',
  'Наведи камеру на QR-код адреса или счёта к оплате': 'Point the camera at an address or payment QR code', 'Имя .ton не найдено': '.ton name not found',
  'Имя .ton': '.ton name', 'Имя скопировано': 'Name copied',
  'Запросить сумму в TON (необязательно)': 'Request an amount in TON (optional)',
  'Все сети': 'All networks',
  'Адреса': 'Addresses',
  'Подключить Telegram': 'Connect Telegram',
  'Starlify Pay временно не работает до 1 января. Кошелёк работает как обычно.': 'Starlify Pay is temporarily unavailable until January 1. The wallet works as usual.',
  'Профиль, подтверждения в боте и Starlify Pay': 'Profile, confirmations in the bot and Starlify Pay',
  'Telegram подключён': 'Telegram connected',
  'Статус': 'Status',
  'Кошелёк открыт в Telegram': 'Wallet is open in Telegram',
  'Подключено': 'Connected',
  'Кошельков в боте': 'Wallets in the bot',
  'Отключить Telegram': 'Disconnect Telegram',
  'Через бота подтверждаются сжигание токенов и вывод из Starlify Pay. Секретная фраза и ключи остаются только на устройстве.': 'Token burns and Starlify Pay withdrawals are confirmed in the bot. Your secret phrase and keys stay on this device.',
  'Подключи Telegram: аккаунт появится в настройках, важные действия будешь подтверждать в боте, заработает Starlify Pay. Секретная фраза и ключи никуда не передаются.': 'Connect Telegram: the account appears in settings, you confirm important actions in the bot and Starlify Pay starts working. Your secret phrase and keys are never sent anywhere.',
  'Подключи приложение к боту, чтобы видеть свой профиль и проекты. Секретная фраза и ключи никуда не передаются.': 'Connect the app to the bot to see your profile and projects. Your secret phrase and keys are never sent anywhere.',
  'Открыть в Tronscan': 'Open in Tronscan',
  'Открыть бота': 'Open the bot'
};
const I18N_RULES = [
  [/^Всего в (\d+) (?:сети|сетях)$/, m => `Total across ${m[1]} network${m[1] === '1' ? '' : 's'}`],
  [/^Минимум (.+) · комиссии ≈ (\$[^ ]+)(.*)$/, m => `Minimum ${m[1]} · fees ≈ ${m[2]}${m[3].replace(' мин', ' min')}`],
  [/^Для комиссии нужно (.+)$/, m => `You need ${m[1]} for the fee`],
  [/^(.+) уничтожены$/, m => `${m[1]} destroyed`],
  [/^Сжечь (\d.*)$/, m => `Burn ${m[1]}`],
  [/^«(.+)» на этом устройстве$/, m => `“${m[1]}” on this device`],
  [/^Профиль: (.+)$/, m => `Profile: ${m[1]}`],
  [/^Имя (\.\S+)$/, m => `${m[1]} name`],
  [/^(.+) за 24ч$/, m => `${m[1]} 24h`],
  [/^Баланс: (.+)$/, m => `Balance: ${m[1]}`],
  [/^Версия (\S+) · Starlify Wallet$/, m => `Version ${m[1]} · Starlify Wallet`],
  [/^Адрес (\S+)$/, m => `${m[1]} address`],
  [/^Последняя (\S+)$/, m => `Last on ${m[1]}`],
  [/^Отправить(?: (.+))?$/, m => 'Send' + (m[1] ? ' ' + m[1] : '')],
  [/^(.+?) → ≈ (.+?)\. Токены придут через несколько секунд$/, m => `${m[1]} → ≈ ${m[2]}. Tokens will arrive in a few seconds`],
  [/^«(.+?)» отправлен на (.+)$/, m => `“${m[1]}” sent to ${m[2]}`],
  [/^(.+?) отключён$/, m => `${m[1]} disconnected`],
  [/^Слишком много попыток\. Подожди (.+?) сек\.$/, m => `Too many attempts. Wait ${m[1]} sec.`],
  [/^Минимальная сумма отправки — (.+)$/, m => `Minimum amount to send — ${m[1]}`],
  [/^Минимум (.+)$/, m => `Minimum ${m[1]}`],
  [/^Недостаточно (.+?): доступно (.+)$/, m => `Not enough ${m[1]}: ${m[2]} available`],
  [/^Недостаточно (.+)$/, m => `Not enough ${m[1]}`],
  [/^Нужно (.+?) TON на газ, остаток вернётся$/, m => `Need ${m[1]} TON for gas, the rest is returned`],
  [/^Нужно (.+?) TON с учётом газа$/, m => `Need ${m[1]} TON including gas`],
  [/^Нужно хотя бы (.+?) TON на газ\. Неиспользованное вернётся$/, m => `Need at least ${m[1]} TON for gas. Unused is returned`],
  [/^Нужно 24 слова, сейчас (.+)\.$/, m => `Need 24 words, got ${m[1]}.`],
  [/^Останется: (.+)$/, m => `Will remain: ${m[1]}`],
  [/^Отдаёшь · доступно (.+)$/, m => `You send · ${m[1]} available`],
  [/^В адресной книге: (.+)$/, m => `In address book: ${m[1]}`],
  [/^Удалить «(.+)» с этого устройства$/, m => `Remove “${I18N[m[1]] || m[1]}” from this device`],
  [/^Слово №(\d+)$/, m => `Word #${m[1]}`],
  [/^(\d+) мин$/, m => `${m[1]} min`],
  [/^Кошелёк · (.+)$/, m => `Wallet · ${m[1]}`],
  [/^ПИН-код спрашивается только при отправке и при показе секретной фразы\. Тип кошелька: (.+)\.$/, m => `PIN is asked only for transfers and showing the recovery phrase. Wallet type: ${m[1]}.`],
  [/^весь баланс · на (.+)$/, m => `whole balance · to ${m[1]}`],
  [/^весь баланс, (.+)$/, m => `whole balance, ${m[1]}`],
  [/^Списывается весь баланс (.+)\.$/, m => `Your whole ${m[1]} balance will be sent.`],
  [/^на (\S*…\S*)$/, m => `to ${m[1]}`],
  [/^от (\S*…\S*|\S+\.\S+)$/, m => `from ${m[1]}`],
  [/^(\d+) сек назад$/, m => `${m[1]} sec ago`],
  [/^(\d+) мин назад$/, m => `${m[1]} min ago`],
  [/^подключён (.+)$/, m => `connected ${m[1]}`],
  [/^Отправка (.+)$/, m => `Sending ${m[1]}`],
  [/^Получатель (\d)$/, m => `Recipient ${m[1]}`],
  [/^Итого: (.+) из (.+)$/, m => `Total: ${m[1]} of ${m[2]}`],
  [/^Всё: (.+)$/, m => `All: ${m[1]}`],
  [/^Примерный доход с (.+)$/, m => `Estimated income on ${m[1]}`],
  [/^(\S+)% в год$/, m => `${m[1]}% per year`],
  [/^(.+) \+ плата сети$/, m => `${m[1]} + network fee`],
  [/^Получено (.+)$/, m => `Received ${m[1]}`],
  [/^Отправлено (.+)$/, m => `Sent ${m[1]}`]
];
function tr(s) { if (I18N[s] !== undefined) return I18N[s]; for (const [re, fn] of I18N_RULES) { const m = s.match(re); if (m) return fn(m); } return s; }
function localizeEl(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) { const v = n.nodeValue, k = v.trim(); if (!k) continue; const t = tr(k); if (t !== k) n.nodeValue = v.replace(k, t); }
  root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el => {
    for (const a of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute(a); if (v == null) continue; const k = v.trim(); if (!k) continue; const t = tr(k); if (t !== k) el.setAttribute(a, t); }
  });
}
let i18nMO;
/* ---------- монета называется Gram (с июня 2026), сеть по-прежнему TON ----------
   Внутри кода и в API остаётся 'TON': меняется только то, что видит человек. Комментарии к переводам не трогаем. */
const gram = t => String(t).replace(/Toncoin/g, 'Gram').replace(/(?<!сет[ьи] |сетей |network )\bTON\b(?!\s?Connect| network|-|\.[a-z])/g, 'GRAM');
let gramMO;
function gramEl(root) {
  const skip = el => el?.closest('.bubble, .user-text, textarea, .words');
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (skip(n.parentElement)) continue;
    const v = gram(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v;
  }
  root.querySelectorAll('[placeholder]').forEach(el => { const v = gram(el.placeholder); if (v !== el.placeholder) el.placeholder = v; });
}
function startGram() {
  gramMO?.disconnect();
  const opt = { childList: true, subtree: true, characterData: true };
  gramEl(app);
  gramMO = new MutationObserver(() => { gramMO.disconnect(); try { gramEl(app); } finally { gramMO.observe(app, opt); } });
  gramMO.observe(app, opt);
}
function startLocalizer() {
  if (i18nMO) { i18nMO.disconnect(); i18nMO = null; }
  if (lang() !== 'en') return startGram();
  localizeEl(app);
  i18nMO = new MutationObserver(() => { i18nMO.disconnect(); try { localizeEl(app); } finally { i18nMO.observe(app, { childList: true, subtree: true, characterData: true }); } });
  i18nMO.observe(app, { childList: true, subtree: true, characterData: true });
  startGram();   // после перевода, иначе он не узнает строки
}
const STORE = 'vxw', NET = 'vxw-net', LOCK_MS = 15 * 60 * 1000;

const S = {
  net: 'mainnet',   // только основная сеть TON
  keyPair: null, wallet: null, raw: '', addr: '',
  balance: 0, rate: { usd: 0, uah: 0 }, jettons: [], events: [], tab: 'tokens',
  draft: null, newWords: null, nfts: [], change24: null, updated: 0, prices: {},
  popImg: (() => { try { return JSON.parse(localStorage.getItem('vxw-popimg')) || {}; } catch (e) { return {}; } })(),
  theme: (() => { try { const t = localStorage.getItem('vxw-theme') || 'ny'; return t === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'std') : t; } catch (e) { return 'ny'; } })(),
  hideScam: (() => { try { return localStorage.getItem('vxw-hidescam') !== '0'; } catch (e) { return false; } })(),
  hideZero: (() => { try { return localStorage.getItem('vxw-hidezero') !== '0'; } catch (e) { return false; } })(),
  hide: (() => { try { return localStorage.getItem('vxw-hide') === '1'; } catch (e) { return false; } })()
};
const VERSIONS = ['v5R1', 'v4R2', 'v3R2'];
const VER_NAME = { v5R1: 'W5', v4R2: 'v4R2', v3R2: 'v3R2' };

/* ---------- helpers ---------- */
const $ = s => app.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeImg = u => /^https:\/\//.test(u || '') ? esc(u) : '';
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const short = a => a ? a.slice(0, 6) + '…' + a.slice(-6) : '';
const fmt = (n, d = 4) => (+n).toLocaleString(numLocale(), { maximumFractionDigits: d });
// мелкие суммы не округляем до нуля: 0,00000001 TON показывается как есть
const fmtAmt = (n, maxDec = 9) => {
  const a = Math.abs(+n), d = a === 0 ? 0 : a >= 1 ? 4 : a >= 0.0001 ? 6 : Math.min(maxDec, 10);
  // отбрасываем лишние знаки, а не округляем: показанная сумма не бывает больше настоящей
  return new Intl.NumberFormat(numLocale(), { maximumFractionDigits: d, roundingMode: 'trunc' }).format((+n).toFixed(10));
};
const api = () => S.net === 'testnet' ? 'https://testnet.tonapi.io' : 'https://tonapi.io';
let tt;
function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = gram(msg); t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 1800);
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(msg || 'Скопировано');
}
/* ---------- иконки (lucide, stroke 1.5) ---------- */
const IC = {
  scan: '<path d="M3 8V6a3 3 0 0 1 3-3h2"/><path d="M16 3h2a3 3 0 0 1 3 3v2"/><path d="M21 16v2a3 3 0 0 1-3 3h-2"/><path d="M8 21H6a3 3 0 0 1-3-3v-2"/><path d="M7 12h10"/>',
  stake: '<path d="M5 20v-3"/><path d="M11 20v-7"/><path d="M17 20V5"/><path d="m13 9 4-4 4 4"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 14h.01"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M8 9l4 12 4-12M8 9l4-6 4 6"/>',
  up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  fingerprint: '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2"/>',
  volume: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
  bell: '<path d="M10.27 21a2 2 0 0 0 3.46 0"/><path d="M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  del: '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/><path d="m12 9 6 6"/><path d="m18 9-6 6"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  key: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
  layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  updown: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>'
};
const ic = (n, size = 18) => `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const STAR = (size = 16) => `<img class="emblem" src="emblem-96.png" width="${size}" height="${size}" alt="">`;
const TON_LOGO = '<svg class="logo-ton" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="#0098EA"/><path fill="#fff" d="M37.56 15.63H18.44c-3.52 0-5.74 3.79-3.98 6.86l11.8 20.45a2 2 0 0 0 3.47 0l11.8-20.45c1.77-3.06-.46-6.86-3.97-6.86Zm-11.3 21.18-2.58-4.98-6.2-11.09a1.08 1.08 0 0 1 .95-1.62h7.82v17.69Zm12.25-16.07-6.2 11.1-2.57 4.97V19.12h7.82c.86 0 1.36.91.95 1.62Z"/></svg>';
const USDT_LOGO = '<svg class="logo-ton" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="#26A17B"/><path fill="#fff" d="M31 25.3v-3.9h8.9v-5.9H16.1v5.9H25v3.9c-7.2.3-12.6 1.8-12.6 3.5s5.4 3.2 12.6 3.5v12.5h6V32.3c7.2-.3 12.6-1.8 12.6-3.5s-5.4-3.2-12.6-3.5Zm0 5.9c-.2 0-1.2.1-3 .1-1.5 0-2.6-.1-3-.1-6.4-.3-11.1-1.4-11.1-2.7s4.7-2.4 11.1-2.7v4.4c.4 0 1.6.1 3 .1 1.7 0 2.6-.1 3-.1v-4.4c6.4.3 11.1 1.4 11.1 2.7s-4.7 2.4-11.1 2.7Z"/></svg>';
/* сумма: целая часть ярко, дробная приглушённо */
function money(n, d = 4, cur = '') {
  const str = Math.abs(+n) > 0 && Math.abs(+n) < 10 ** -d ? fmtAmt(n) : fmt(n, d), k = str.lastIndexOf(',');
  const int = k < 0 ? str : str.slice(0, k), frac = k < 0 ? '' : str.slice(k);
  return `${int}<span class="frac">${frac}</span>${cur ? `<span class="cur">${cur}</span>` : ''}`;
}
/* Копирование сид-фразы: через минуту пробуем очистить буфер обмена */
let clipTimer;
async function copySeed(words) {
  await copy(words.join(' '), 'Фраза скопирована. Буфер очистится через минуту');
  clearTimeout(clipTimer);
  clipTimer = setTimeout(() => { navigator.clipboard?.writeText(' ').catch(() => {}); }, 60000);
}
/* TonAPI без ключа пускает ~1 запрос в секунду: на 429 ждём и повторяем */
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fetchRetry(url, opts) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, opts);
    if (r.status !== 429 || i >= 4) return r;
    await sleep(1100 * (i + 1));
  }
}
async function get(path) {
  const r = await fetchRetry(api() + path);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
/* ---------- несколько кошельков ----------
   vxw-wallets = { active, list: [{ id, name, ver, pub, raw, kind, v, salt, iv, ct }] }
   Каждая запись — зашифрованная фраза своего кошелька. Старый формат (один кошелёк в 'vxw') переносится автоматически. */
const WALLETS = 'vxw-wallets';
function readWallets() {
  try { const w = JSON.parse(localStorage.getItem(WALLETS)); if (w && Array.isArray(w.list) && w.list.length) return w; } catch (e) {}
  try {
    const old = JSON.parse(localStorage.getItem(STORE));
    if (old && old.ct) {
      const w = { active: 'w1', list: [{ id: 'w1', name: 'Кошелёк 1', ...old }] };
      localStorage.setItem(WALLETS, JSON.stringify(w)); localStorage.removeItem(STORE);
      return w;
    }
  } catch (e) {}
  return null;
}
function writeWallets(w) { localStorage.setItem(WALLETS, JSON.stringify(w)); }
function loadStore() { const w = readWallets(); return w ? (w.list.find(x => x.id === w.active) || w.list[0]) : null; }
function saveWalletRecord(rec, replaceActive) {
  const w = readWallets() || { active: null, list: [] };
  const key = x => String(x.raw || '').toLowerCase();
  const same = !replaceActive && key(rec) && w.list.find(x => key(x) === key(rec));
  if (same) {
    // тот же адрес уже есть: «только просмотр» становится полноценным, остальное не дублируется
    if (same.kind === 'watch' && rec.kind !== 'watch') { const keep = { id: same.id, name: same.name, color: same.color, sticker: same.sticker, photo: same.photo }; Object.keys(same).forEach(k => delete same[k]); Object.assign(same, rec, keep); }
    else setTimeout(() => toast('Этот кошелёк уже добавлен'), 600);
    w.active = same.id; writeWallets(w); return;
  }
  const i = w.list.findIndex(x => x.id === w.active);
  if (replaceActive && i >= 0) { rec.id = w.active; rec.name = w.list[i].name; w.list[i] = rec; }
  else {
    rec.id = 'w' + Date.now().toString(36);
    let n = w.list.length + 1; while (w.list.some(x => x.name === `Кошелёк ${n}`)) n++;
    rec.name = rec.name || `Кошелёк ${n}`;
    w.list.push(rec); w.active = rec.id;
  }
  writeWallets(w);
}
function walletName() { return loadStore()?.name || (lang() === 'en' ? 'Wallet' : 'Кошелёк'); }
const STICKERS = ['💎', '🚀', '⭐', '🔥', '🐳', '🦊', '🐸', '🐱', '🐶', '🦄', '👑', '💰', '🎯', '🍀', '⚡', '🌙', '🎮', '🛍️', '🏦', '🔒', '🌊', '🍕', '❤️', '😎', '🐼', '🍩', '🎵', '🌈', '🧊'];
const WCOLORS = ['#1677c9', '#7c5cff', '#e5484d', '#e8a23a', '#30a46c', '#3a3f47', '#2b3342', '#8a8f98', '#ff7a7a', '#ff9f66', '#f5c04a', '#79c56b', '#5b8cf0', '#52c0e8', '#c264d8', '#e86a9a'];
const WICONS = ['wallet', 'key', 'gem', 'layers', 'send', 'clock', 'activity', 'image', 'settings', 'link', 'check'].map(n => 'i:' + n);
const stickerHtml = (st, size) => WICONS.includes(st) ? ic(st.slice(2), size) : st;
function walletAvatar(rec, size = 40) {
  if (/^data:image\/jpeg;base64,[\w+\/=]+$/.test(rec?.photo || '')) return `<img class="photo" src="${rec.photo}" width="${size}" height="${size}" alt="">`;
  const bg = WCOLORS.includes(rec?.color) ? rec.color : '#3a3f47';
  const st = STICKERS.includes(rec?.sticker) || WICONS.includes(rec?.sticker) ? rec.sticker : null;
  return `<span class="wav" style="width:${size}px;height:${size}px;background:${bg};font-size:${Math.round(size * (st ? 0.55 : 0.42))}px">${st ? stickerHtml(st, Math.round(size * 0.55)) : esc((rec?.name || (lang() === 'en' ? 'Wallet' : 'Кошелёк'))[0].toUpperCase())}</span>`;
}
function resetWalletState() {
  forgetSecret();
  Object.assign(S, { wallet: null, raw: '', addr: '', balance: 0, jettons: [], events: [], nfts: [], loaded: false, updated: 0, rateAt: 0, draft: null, evMore: null, banned: false, tonName: '', evQuery: '', evFilter: '' });
  lastSig = '';
  hist.length = 0;
  Object.assign(S, { swap: null, trx: null, chn: null, xs: null, tcReq: null, spay: null, coinId: null, assetId: null, newWords: null, backup: null });
  Object.assign(TRXS, { trx: 0n, usdt: 0n, ok: false, err: '', hist: [] });
  CHS.v = {}; CHS.at = 0;
  closeScanner();
  const pk = document.getElementById('picker'); if (pk) pk.hidden = true;
}
async function switchWallet(id) {
  const w = readWallets(); if (!w || !w.list.some(x => x.id === id)) return;
  w.active = id; writeWallets(w);
  resetWalletState();
  await openPublic();
  S.tab = 'tokens';
  render('home'); refresh();
}
/* после входа/создания: если есть ожидающий запрос подключения (из ссылки/QR) — показать его */
function afterOpen() {
  if (S.tcPending && S.addr && !S.banned) { render('tcConnect'); refresh(); return; }
  if (S.payId && S.addr && !S.banned) { render('payInv'); return; }
  render('home'); refresh();
}

/* ---------- crypto ---------- */
/* v1 — 310 тыс. кругов, v2 — 1,2 млн: 6-значный ПИН при краже хранилища перебирать в ~4 раза дороже.
   Старые записи тихо переводятся на v2 при первом успешном входе. */
const KDF_IT = { 1: 310000, 2: 1200000 };
async function deriveKey(pass, salt, v = 2) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: KDF_IT[v] || KDF_IT[1], hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptWords(words, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, 2);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(words.join(' '))));
  return { v: 2, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}
async function upgradeKdf(id, pass, words) {
  try {
    const enc = await encryptWords(words, pass);
    if ((await decryptWords(pass, enc)).join(' ') !== words.join(' ')) return;
    const w = readWallets(), rec = w && w.list.find(x => x.id === id);
    if (!rec || (rec.v || 1) >= 2) return;
    Object.assign(rec, { v: enc.v, salt: enc.salt, iv: enc.iv, ct: enc.ct });
    writeWallets(w);
  } catch (e) {}
}
async function decryptWords(pass, s = loadStore()) {
  if (!s) throw new Error('no wallet');
  const key = await deriveKey(pass, unb64(s.salt), s.v || 1);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) }, key, unb64(s.ct));
  const wds = td.decode(pt).split(' ');
  if ((s.v || 1) < 2 && s.id) upgradeKdf(s.id, pass, wds.slice());
  trxRemember(s.pub, wds);
  return wds;
}

/* ---------- вход по отпечатку / Face ID (WebAuthn PRF) ----------
   Биометрия — только дополнительный способ: под ключом от отпечатка хранится
   зашифрованный ПИН-код. Сам отпечаток и ключ никуда не уходят. ПИН всегда остаётся
   запасным входом, поэтому доступ к кошельку потерять нельзя. */
const BIO = 'vxw-bio';
function bioData() { try { return JSON.parse(localStorage.getItem(BIO)); } catch (e) { return null; } }
function bioEnabled() { return !!bioData(); }
function bioDisable() { try { localStorage.removeItem(BIO); } catch (e) {} }
async function bioSupported() {
  try { return !!(window.PublicKeyCredential && navigator.credentials && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
  catch (e) { return false; }
}
async function bioPrf(credId, salt) {
  try {
    const assertion = await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: credId }],
      userVerification: 'required', timeout: 60000,
      extensions: { prf: { eval: { first: salt } } }
    } });
    const res = assertion && assertion.getClientExtensionResults && assertion.getClientExtensionResults();
    const first = res && res.prf && res.prf.results && res.prf.results.first;
    return first ? new Uint8Array(first) : null;
  } catch (e) { return null; }
}
async function bioEnable(pin) {
  try { (await decryptWords(pin)).fill(''); } catch (e) { return 'Неверный ПИН-код'; }
  const salt = crypto.getRandomValues(new Uint8Array(32));
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Starlify Wallet', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'starlify-wallet', displayName: 'Starlify Wallet' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000, extensions: { prf: {} }
    } });
  } catch (e) { return 'Не удалось включить биометрию'; }
  if (!cred) return 'Не удалось включить биометрию';
  const credId = new Uint8Array(cred.rawId);
  const secret = await bioPrf(credId, salt);
  if (!secret) return 'Этот браузер не поддерживает биометрию для шифрования';
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'AES-GCM' }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(pin)));
  try { localStorage.setItem(BIO, JSON.stringify({ id: b64(credId), salt: b64(salt), iv: b64(iv), ct: b64(ct) })); }
  catch (e) { return 'Не удалось сохранить'; }
  return true;
}
async function bioUnlockPin() {
  const d = bioData(); if (!d) return null;
  const secret = await bioPrf(unb64(d.id), unb64(d.salt));
  if (!secret) return null;
  try {
    const key = await crypto.subtle.importKey('raw', secret, { name: 'AES-GCM' }, false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(d.iv) }, key, unb64(d.ct));
    return td.decode(pt);
  } catch (e) { return null; }
}

/* ---------- W5 (wallet v5r1) ----------
   Стандартный кошелёк Tonkeeper с 2024 года. В TonWeb его нет, поэтому собран здесь
   по спецификации TON; код контракта взят из сети, хэш сверяется при запуске. */
const W5_CODE = 'te6cckECFAEAAoEAART/APSkE/S88sgLAQIBIAINAgFIAwQC3NAg10nBIJFbj2Mg1wsfIIIQZXh0br0hghBzaW50vbCSXwPgghBleHRuuo60gCDXIQHQdNch+kAw+kT4KPpEMFi9kVvg7UTQgQFB1yH0BYMH9A5voTGRMOGAQNchcH/bPOAxINdJgQKAuZEw4HDiEA8CASAFDAIBIAYJAgFuBwgAGa3OdqJoQCDrkOuF/8AAGa8d9qJoQBDrkOuFj8ACAUgKCwAXsyX7UTQcdch1wsfgABGyYvtRNDXCgCAAGb5fD2omhAgKDrkPoCwBAvIOAR4g1wsfghBzaWduuvLgin8PAeaO8O2i7fshgwjXIgKDCNcjIIAg1yHTH9Mf0x/tRNDSANMfINMf0//XCgAK+QFAzPkQmiiUXwrbMeHywIffArNQB7Dy0IRRJbry4IVQNrry4Ib4I7vy0IgikvgA3gGkf8jKAMsfAc8Wye1UIJL4D95w2zzYEAP27aLt+wL0BCFukmwhjkwCIdc5MHCUIccAs44tAdcoIHYeQ2wg10nACPLgkyDXSsAC8uCTINcdBscSwgBSMLDy0InXTNc5MAGk6GwShAe78uCT10rAAPLgk+1V4tIAAcAAkVvg69csCBQgkXCWAdcsCBwS4lIQseMPINdKERITAJYB+kAB+kT4KPpEMFi68uCR7UTQgQFB1xj0BQSdf8jKAEAEgwf0U/Lgi44UA4MH9Fvy4Iwi1woAIW4Bs7Dy0JDiyFADzxYS9ADJ7VQAcjDXLAgkji0h8uCS0gDtRNDSAFETuvLQj1RQMJExnAGBAUDXIdcKAPLgjuLIygBYzxbJ7VST8sCN4gAQk1vbMeHXTNC01sNe';
const W5_CODE_HASH = '20834b7b72b112147e1b2fb457b84e74d1a30f04f737d4f62a668e9552d2b72f';
class W5Wallet {
  constructor(publicKey, testnet) {
    this.publicKey = publicKey;
    this.walletId = testnet ? 2147483645 : 2147483409;   // network_id XOR context (workchain 0, subwallet 0)
    this.code = TW.boc.Cell.oneFromBoc(TW.utils.base64ToBytes(W5_CODE));
    const self = this;
    this.methods = { transfer: p => ({ getQuery: () => self.transferQuery(p) }), transfers: p => ({ getQuery: () => self.transfersQuery(p) }) };
  }
  data() {
    const d = new TW.boc.Cell();
    d.bits.writeBit(1); d.bits.writeUint(0, 32); d.bits.writeUint(this.walletId, 32);
    d.bits.writeBytes(this.publicKey); d.bits.writeBit(0);
    return d;
  }
  stateInit() {
    const s = new TW.boc.Cell();
    s.bits.writeBit(0); s.bits.writeBit(0);
    s.bits.writeBit(1); s.refs.push(this.code);
    s.bits.writeBit(1); s.refs.push(this.data());
    s.bits.writeBit(0);
    return s;
  }
  async getAddress() {
    if (!this.addr) {
      if (TW.utils.bytesToHex(await this.code.hash()) !== W5_CODE_HASH) throw new Error('W5 code hash mismatch');
      this.addr = new TW.utils.Address('0:' + TW.utils.bytesToHex(await this.stateInit().hash()));
    }
    return this.addr;
  }
  async transferQuery({ secretKey, toAddress, amount, seqno, payload, sendMode }) {
    return this.transfersQuery({ secretKey, seqno, messages: [{ toAddress, amount, payload, sendMode }] });
  }
  async transfersQuery({ secretKey, seqno, messages, validUntil }) {
    const C = TW.boc.Cell;
    // список действий: каждое следующее ссылается на предыдущее
    let act = new C();
    for (const m of messages) {
      // W5 принимает от внешних сообщений только режимы с флагом +2
      const mode = m.sendMode === 128 ? 130 : ((m.sendMode ?? 3) | 2);
      const msg = TW.Contract.createOutMsg(m.toAddress, m.amount, m.payload || '', m.stateInit || null);
      const a = new C();
      a.refs.push(act);
      a.bits.writeUint(0x0ec3c86d, 32); a.bits.writeUint(mode, 8); a.refs.push(msg);
      act = a;
    }
    const sm = new C();
    sm.bits.writeUint(0x7369676e, 32);                    // "sign"
    sm.bits.writeUint(this.walletId, 32);
    sm.bits.writeUint(seqno === 0 ? 0xffffffff : (validUntil || Math.floor(Date.now() / 1000) + 60), 32);
    sm.bits.writeUint(seqno, 32);
    sm.bits.writeBit(1); sm.refs.push(act);
    sm.bits.writeBit(0);
    const sig = secretKey ? TW.utils.nacl.sign.detached(await sm.hash(), secretKey) : new Uint8Array(64);
    const body = new C(); body.writeCell(sm); body.bits.writeBytes(sig);
    const addr = await this.getAddress();
    return TW.Contract.createCommonMsgInfo(TW.Contract.createExternalMessageHeader(addr), seqno === 0 ? this.stateInit() : null, body);
  }
}
function makeWallet(ver, publicKey) {
  return ver === 'v5R1' ? new W5Wallet(publicKey, S.net === 'testnet')
    : new TW.Wallets.all[ver](new TW.HttpProvider(), { publicKey, wc: 0 });
}

/* ---------- wallet ---------- */
async function openWallet(words, ver) {
  ver = VERSIONS.includes(ver) ? ver : (loadStore()?.ver || 'v4R2');
  const kp = await MN.mnemonicToKeyPair(words);
  const w = makeWallet(ver, kp.publicKey);
  S.ver = ver;
  const a = await w.getAddress();
  S.keyPair = kp; S.pub = kp.publicKey; S.wallet = w; S.addrObj = a;
  trxRemember(TW.utils.bytesToHex(kp.publicKey), words);
  setAddr();
}
/* Обычное открытие: только публичный ключ, секретный ключ не расшифровывается */
async function openPublic() {
  const st = loadStore();
  S.ver = st.ver || 'v4R2';
  S.watch = st.kind === 'watch';
  if (S.watch) { S.pub = null; S.wallet = null; S.addrObj = new TW.utils.Address(st.raw); }
  else {
    S.pub = TW.utils.hexToBytes(st.pub);
    S.wallet = makeWallet(S.ver, S.pub);
    S.addrObj = await S.wallet.getAddress();
  }
  S.tonName = '';
  setAddr();
  loadCache();          // последние данные — на экран сразу, свежие подтянутся следом
  setTimeout(tcListen, 0);
  loadTonName();        // подтянуть имя .ton (TON DNS), если у адреса оно есть
  checkBan().then(b => { S.banned = b; if (b && !['phrase', 'pin', 'wallets', 'reset'].includes(S.view)) render('banned'); });
}
const nameZone = n => /\.t\.me$/i.test(n) ? '.t.me' : '.' + String(n).split('.').pop().toLowerCase();
/* имя .ton владельца адреса (обратное разрешение через TonAPI) — только для показа */
async function loadTonName() {
  const raw = S.raw;
  try {
    const r = await get(`/v2/accounts/${encodeURIComponent(raw)}/dns/backresolve`);
    if (raw !== S.raw) return;   // пока ждали ответ, открыли другой кошелёк
    const d = (r && r.domains) || [];
    const name = typeof d[0] === 'string' ? d[0] : (d[0] && (d[0].name || d[0].domain)) || '';
    if (name) { S.tonName = name; if (S.view === 'receive') render('receive'); }
  } catch (e) {}
}
/* ---------- блокировка адреса администратором (бот Starlify) ----------
   Если бот недоступен, кошелёк работает как обычно. Деньги заблокированного адреса остаются его владельцу. */
const BOT_API = 'https://starlify-bot.onrender.com';
/* пуш о входящих при закрытом приложении: подписка браузера хранится на сервере бота вместе с адресом (ключей там нет) */
const b64u = k => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pushSync(on) {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined' || !S.raw || S.net !== 'mainnet') return;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!on) {
      if (sub) { fetch(`${BOT_API}/api/push/unsub`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe(); }
      return;
    }
    if (Notification.permission !== 'granted') return;
    if (!sub) {
      const key = (await (await fetch(`${BOT_API}/api/push/key`)).json()).key;
      if (!key) return;
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
    }
    await fetch(`${BOT_API}/api/push/sub`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ a: S.raw, sub: sub.toJSON() }) });
  } catch (e) {}
}
async function checkBan() {
  try {
    const src = TG_INIT ? 'tg' : (matchMedia('(display-mode: standalone)').matches ? 'app' : 'web');
    const r = await fetch(`${BOT_API}/api/check`, {
      method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ a: S.raw, net: S.net, ver: S.ver, src, dev: DEVICE, bal: S.balance || 0, init: TG_INIT })
    });
    if (!r.ok) return false;
    const banned = !!(await r.json()).banned;
    if (!banned && notifyOn()) pushSync(true);
    return banned;
  } catch (e) { return false; }
}
function viewBanned() {
  app.innerHTML = `<div class="view status"><div class="big fail">${ic('x', 36)}</div>
    <h2>Доступ ограничен</h2>
    <p class="muted">Этот кошелёк заблокирован администрацией Starlify. Деньги остаются твоими: их можно вывести через любой TON-кошелёк по секретной фразе</p>
    <button class="btn" id="b-phrase">Показать секретную фразу</button>
    ${(readWallets()?.list.length || 0) > 1 ? '<button class="btn" id="b-wallets">Другие кошельки</button>' : ''}
  </div>`;
  $('#b-phrase').onclick = () => render('phrase');
  const bw = $('#b-wallets'); if (bw) bw.onclick = () => render('wallets');
}
function forgetSecret() { if (S.keyPair) S.keyPair.secretKey.fill(0); S.keyPair = null; }
function setAddr() {
  S.raw = S.addrObj.toString(false).toLowerCase();
  S.addr = S.addrObj.toString(true, true, false, S.net === 'testnet');
}
function lock() {
  if (S.keyPair) { S.keyPair.secretKey.fill(0); }
  S.keyPair = null; S.wallet = null; S.balance = 0; S.jettons = []; S.events = []; S.nfts = []; S.loaded = false;
  const pk = document.getElementById('picker'); if (pk) pk.hidden = true;
  closeScanner();
  S.newWords = null; S.backup = null;
  render('unlock');
}
let idle;
function bumpIdle() { clearTimeout(idle); const ms = lockMs(); if (S.keyPair && ms) idle = setTimeout(() => { lock(); toast('Кошелёк заблокирован'); }, ms); }
['pointerdown', 'keydown'].forEach(e => addEventListener(e, bumpIdle, { passive: true }));

/* популярные токены: показываются даже с нулевым балансом */
const POPULAR = [
  { id: '0:b113a994b5024a16719f69139328eb759596c38a25f59028b146fecdc3621dfe', friendly: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs', name: 'Tether USD', symbol: 'USD₮', decimals: 6, logo: () => USDT_LOGO },
  { id: '0:2f956143c461769579baef2e32cc2d7bc18283f40d20bb03e432cd603ac33ffc', friendly: 'EQAvlWFDxGF2lXm67y4yzC17wYKD9A0guwPkMs1gOsM__NOT', name: 'Notcoin', symbol: 'NOT', decimals: 9 },
  { id: '0:afc49cb8786f21c87045b19ede78fc6b46c51048513f8e9a6d44060199c1bf0c', friendly: 'EQCvxJy4eG8hyHBFsZ7eePxrRsUQSFE_jpptRAYBmcG_DOGS', name: 'DOGS', symbol: 'DOGS', decimals: 9 },
  { id: '0:bdf3fa8098d129b54b4f73b5bac5d1e1fd91eb054169c3916dfc8ccd536d1000', friendly: 'EQC98_qAmNEptUtPc7W6xdHh_ZHrBUFpw5Ft_IzNU20QAJav', name: 'Tonstakers TON', symbol: 'tsTON', decimals: 9 }
];
// значки по умолчанию, чтобы монеты не показывались буквой до ответа tonapi
[[1, 'https://cache.tonapi.io/imgproxy/4KCMNm34jZLXt0rqeFm4rH-BK4FoK76EVX9r0cCIGDg/rs:fill:200:200:1/g:no/aHR0cHM6Ly9jZG4uam9pbmNvbW11bml0eS54eXovY2xpY2tlci9ub3RfbG9nby5wbmc.webp'],
  [2, 'https://cache.tonapi.io/imgproxy/6Pb0sBFy_AzW6l39EIHGs-Iz4eLbbZUh8AYY_Xq-rcg/rs:fill:200:200:1/g:no/aHR0cHM6Ly9jZG4uZG9ncy5kZXYvZG9ncy5wbmc.webp'],
  [3, 'https://cache.tonapi.io/imgproxy/GjhSro_E6Qxod2SDQeDhJA_F3yARNomyZFKeKw8TVOU/rs:fill:200:200:1/g:no/aHR0cHM6Ly90b25zdGFrZXJzLmNvbS9qZXR0b24vbG9nby5zdmc.webp']
].forEach(([i, u]) => { S.popImg[POPULAR[i].id] ||= u; });
const cacheKey = () => 'vxw-cache-' + S.raw;
function saveCache() {
  try {
    localStorage.setItem(cacheKey(), JSON.stringify({ balance: S.balance, jettons: S.jettons, events: S.events.slice(0, 40), nfts: S.nfts.slice(0, 60),
      rate: S.rate, prices: S.prices, change24: S.change24, updated: S.updated }));
  } catch (e) {}
}
function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey())); if (!c) return false;
    Object.assign(S, { balance: c.balance || 0, jettons: c.jettons || [], events: c.events || [], nfts: c.nfts || [],
      rate: c.rate || { usd: 0, uah: 0 }, prices: c.prices || {}, change24: c.change24 ?? null, updated: c.updated || 0, loaded: true });
    return true;
  } catch (e) { return false; }
}
let lastSig = '';
const paint = () => {
  if (S.view !== 'home') return;
  const sig = JSON.stringify([S.market?.at, Object.entries(CHS.v).map(([k, v]) => k + v).join(), S.balance, S.rate, S.prices, S.jettons.map(j => j.balance + j.jetton.address), S.tab === 'history' ? S.events.length : 0, S.nfts.length, S.hide, S.hideZero, S.tab]);
  if (sig === lastSig && document.querySelector('#app .balance')) { const a = document.getElementById('ago'); if (a) a.textContent = agoText(); return; }
  lastSig = sig; renderHome();
};

async function refresh() {
  if (!S.raw || S.refreshing) return;
  S.refreshing = true;
  const raw = encodeURIComponent(S.raw);
  try {
    // 1) баланс TON — сразу на экран
    try { const a = await get(`/v2/accounts/${raw}`); const nb = Number(a.balance) / 1e9; if (S.loaded && nb > S.balance + 1e-7) { chime('in'); notifyIn(nb - S.balance); } S.balance = nb; S.status = a.status; S.loaded = true; S.updated = Date.now(); paint(); } catch (e) {}
    // 2) курсы TON и популярных токенов одним запросом
    if (Date.now() - (S.rateAt || 0) > 60000) {
      try {
        const r = await fetchRetry(`https://tonapi.io/v2/rates?tokens=ton,${POPULAR.map(t => t.friendly).join(',')}&currencies=usd,${FC.toLowerCase()}`).then(x => x.ok ? x.json() : Promise.reject(x.status));
        const rates = r.rates || {}, t = rates.TON || rates.ton;
        if (t?.prices) {
          S.rate = { usd: t.prices.USD, uah: t.prices[FC] }; S.rateAt = Date.now();
          const ch = parseFloat(String(t.diff_24h?.USD || '').replace('−', '-').replace('%', ''));
          S.change24 = Number.isFinite(ch) ? ch : null;
        }
        S.prices = S.prices || {};
        for (const tok of POPULAR) {
          const v = rates[tok.friendly] || rates[tok.id] || rates[tok.id.toUpperCase()];
          if (v?.prices?.USD) S.prices[tok.id] = v.prices.USD;
        }
        paint();
      } catch (e) {}
    }
    // 3) токены
    try {
      const j = await get(`/v2/accounts/${raw}/jettons?currencies=usd`);
      S.jettons = (j.balances || []).filter(x => x.balance !== '0');
      paint();
    } catch (e) {}
    // 4) история, спам-переводы прячем
    try {
      const ev = await get(`/v2/accounts/${raw}/events?limit=40`);
      const fresh = ev.events || [];
      // свежая первая страница + уже подгруженные старые операции
      const ids = new Set(fresh.map(e => e.event_id));
      const older = S.events.filter(e => !ids.has(e.event_id) && fresh.length && e.lt < fresh[fresh.length - 1].lt);
      S.events = fresh.concat(older);
      if (S.evMore == null) S.evMore = fresh.length >= 40;
      paint();
    } catch (e) { S.evFail = true; }
    // 5) NFT
    try {
      const n = await get(`/v2/accounts/${raw}/nfts?limit=60&indirect_ownership=false`);
      S.nfts = n.nft_items || []; S.nftFail = false; paint();
    } catch (e) { S.nftFail = true; }
    S.loaded = true; S.updated = Date.now();
    saveCache(); paint();
    // 6) логотипы популярных токенов — один раз, потом из памяти
    for (const t of POPULAR) {
      if (t.logo || S.popImg[t.id]) continue;
      try { const m = await get(`/v2/jettons/${t.friendly}`); const u = m.preview || m.metadata?.image; if (/^https:\/\//.test(u || '')) { S.popImg[t.id] = u; try { localStorage.setItem('vxw-popimg', JSON.stringify(S.popImg)); } catch (e) {} } } catch (e) {}
    }
    if ((S.evFail || S.nftFail) && !S.retryT) { S.evFail = false; S.nftFail = false; S.retryT = setTimeout(() => { S.retryT = 0; refresh(); }, 4000); }
  } finally { S.refreshing = false; }
}

/* При импорте смотрим, на какой версии кошелька лежат деньги */
async function detectVersion(words) {
  try {
    const kp = await MN.mnemonicToKeyPair(words);
    const found = await Promise.all(VERSIONS.map(async v => {
      const a = await makeWallet(v, kp.publicKey).getAddress();
      try { const acc = await get(`/v2/accounts/${encodeURIComponent(a.toString(false))}`); return { v, bal: Number(acc.balance), active: acc.status === 'active' }; }
      catch (e) { return { v, bal: 0, active: false }; }
    }));
    kp.secretKey.fill(0);
    found.sort((a, b) => (b.active - a.active) || (b.bal - a.bal));
    return found[0].active || found[0].bal > 0 ? found[0].v : 'v5R1';
  } catch (e) { return 'v5R1'; }
}

/* ---------- ПИН-код ---------- */
const PIN_NEW = 6, ATT = 'vxw-att';
const pinLen = (rec = loadStore()) => rec?.len || 4;
function attempts() { try { return JSON.parse(localStorage.getItem(ATT)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
function setAttempts(a) { try { localStorage.setItem(ATT, JSON.stringify(a)); } catch (e) {} }
let pinKey = null;
addEventListener('keydown', e => { if (pinKey && document.querySelector('.pin-view')) pinKey(e); });
/* opts: { title, sub, back, forgot, throttle, check: async pin => true | false | 'текст ошибки' } */
const FINGER = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 8.5a8.5 8.5 0 0 1 14 0M3.8 13a8.2 8.2 0 0 1 .6-2.6M20.2 11a9 9 0 0 1 .1 4.5M7 19.5C6 17.5 6 15.5 6 13a6 6 0 0 1 12 0c0 1.5 0 3-.4 4.5M9.5 21c-1-2.5-1.2-5-1.2-8a3.7 3.7 0 0 1 7.4 0c0 3-.2 5.5-1.2 7.5M12 13c0 3 0 5.5-.8 8"/></svg>';
function pinPad(opts) {
  S.view = 'pin';
  let pin = '', busy = false;
  const size = opts.len || pinLen();
  app.innerHTML = `<div class="view pin-view">
    ${opts.back ? `<button class="back" id="b-back">${ic('back', 16)}Назад</button>` : ''}
    <h2>${esc(opts.title)}</h2>
    <p class="muted">${esc(opts.sub || '')}</p>
    <div class="dots" id="dots">${'<i></i>'.repeat(size)}</div>
    <div class="err" id="err"></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}${opts.throttle && !opts.noBio && window.NativeApp?.bioEnabled() ? `<button type="button" class="fp" id="b-finger" aria-label="Войти по отпечатку">${FINGER}</button>` : opts.bio && bioEnabled() ? `<button type="button" class="fp" id="b-bio" aria-label="Войти по отпечатку">${FINGER}</button>` : '<span></span>'}<button data-k="0">0</button><button data-k="del" aria-label="Стереть">${ic('del', 24)}</button></div>
    ${opts.forgot ? '<button class="btn danger" id="b-forgot">Забыл(а) ПИН-код</button>' : ''}
  </div>`;
  const dots = () => { const d = $('#dots'); if (d) d.querySelectorAll('i').forEach((x, i) => x.classList.toggle('on', i < pin.length)); };
  const press = async k => {
    if (busy || !$('#dots')) return;
    if (opts.throttle) {
      const a = attempts();
      if (Date.now() < a.until) { $('#err').textContent = `Слишком много попыток. Подожди ${Math.ceil((a.until - Date.now()) / 1000)} сек.`; return; }
    }
    if (k === 'del') { pin = pin.slice(0, -1); dots(); return; }
    if (pin.length >= size) return;
    pin += k; dots(); $('#err').textContent = '';
    if (pin.length < size) return;
    busy = true;
    const r = await opts.check(pin);
    busy = false;
    if (r === true) { if (opts.throttle) setAttempts({ n: 0, until: 0 }); return; }
    if (!$('#dots')) return;
    let msg = typeof r === 'string' ? r : 'Неверный ПИН-код';
    if (opts.throttle && r === false) {
      const a = attempts(); a.n++;
      if (a.n >= 5) { a.until = Date.now() + 30000 * 2 ** (a.n - 5); msg = `Неверный ПИН-код. Следующая попытка через ${Math.round((a.until - Date.now()) / 1000)} сек.`; }
      else msg += ` (осталось попыток: ${5 - a.n})`;
      setAttempts(a);
    }
    $('#dots').classList.add('shake'); setTimeout(() => $('#dots')?.classList.remove('shake'), 400);
    $('#err').textContent = msg;
    pin = ''; dots();
  };
  app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { navigator.vibrate?.(12); press(b.dataset.k); });
  pinKey = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
  const finger = $('#b-finger');
  if (finger) finger.onclick = () => {
    window.onBio = async (ok, saved) => {
      if (!ok || !$('#dots') || busy) return;
      if (Date.now() < attempts().until) return;
      pin = ''; for (const k of saved) await press(k);
      // ПИН сменился — сохранённый больше не подходит
      if ($('#err')?.textContent) NativeApp.bioClear();
    };
    NativeApp.bioLoad();
  };
  if (opts.back) $('#b-back').onclick = opts.back;
  if (opts.forgot) $('#b-forgot').onclick = opts.forgot;
  if (opts.bio && bioEnabled()) {
    const bb = $('#b-bio');
    if (bb) bb.onclick = async () => {
      $('#err').textContent = ''; bb.disabled = true;
      const p = await bioUnlockPin(); bb.disabled = false;
      if (!p) { $('#err').textContent = 'Не удалось. Введи ПИН-код'; return; }
      const r = await opts.check(p);
      if (r !== true && $('#err')) $('#err').textContent = typeof r === 'string' ? r : 'Неверный ПИН-код';
    };
  }
}

/* ---------- views ---------- */
let navTimer = 0, goingBack = false, inView = false;
const hist = [];
const NOBACK = new Set(['trxdone', 'chndone', 'welcome']);
const NOHIST = new Set(['trxdone', 'chndone', 'pin', 'unlock', 'setpass']);
const WATCH_BLOCK = new Set(['send', 'confirmSend', 'swap', 'nftSend', 'nftConfirm', 'nftPick', 'tcList', 'tcLink', 'tcScan', 'tcConnect', 'tcTx', 'payInv', 'spay', 'tron', 'trxsend', 'trxconfirm', 'chnsend', 'chnconfirm', 'xswap', 'xconfirm', 'swapconfirm', 'chncoin', 'chnpick', 'chnrcv', 'trxrcv', 'rcvnet', 'phrase', 'changepin']);
function render(view, arg) {
  if (S.watch && WATCH_BLOCK.has(view)) { toast('Это кошелёк только для просмотра: ключей здесь нет'); if (S.view === 'home') return; view = 'home'; arg = undefined; }
  const prev = S.view, prevArg = S.viewArg;
  if (view === 'home') hist.length = 0;
  else if (prev && prev !== view && !goingBack && !inView && !NOHIST.has(prev)) { hist.push([prev, prevArg]); if (hist.length > 30) hist.shift(); }
  const wasBack = goingBack; goingBack = false;
  S.view = view; S.viewArg = arg;
  const sp = document.getElementById('splash');
  if (sp && !sp.dataset.out) { sp.dataset.out = '1'; setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 320); }, Math.max(0, 700 - performance.now())); }
  document.body.classList.remove('still');
  const outer = inView; inView = true;
  try { (V[view] || V.welcome)(arg); inView = outer; }
  catch (e) {
    inView = outer;
    console.error(e);
    if (view !== 'home' && V.home) { S.view = 'home'; try { V.home(); } catch (e2) { console.error(e2); } }
    toast('Что-то пошло не так, экран перезапущен');
  }
  scrollTo(0, 0);
  const bb = document.getElementById('b-back');
  if (bb && S.view === view && view !== 'home' && !NOBACK.has(view) && hist.length && !(view === 'settings' && S.setPage)) {
    bb.onclick = () => { const [v, a] = hist.pop(); goingBack = true; render(v, a); };
  }
  if (prev !== view) { document.body.classList.toggle('navb', wasBack); document.body.classList.add('nav'); clearTimeout(navTimer); navTimer = setTimeout(() => document.body.classList.remove('nav'), 260); }
}
const V = {};
V.banned = viewBanned;

/* ---------- установка как приложение ---------- */
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { installEvt = null; toast('Приложение установлено'); });
const installBtn = () => isStandalone() ? '' : '<button class="btn" id="b-install">⤓ Установить приложение на ПК или телефон</button>';
function bindInstall() {
  const b = $('#b-install'); if (!b) return;
  b.onclick = async () => {
    if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; }
    else render('install');
  };
}
V.install = () => {
  const back = S.raw ? 'settings' : 'welcome';
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Установить приложение</h2>
    <p class="muted">Кошелёк ставится как обычное приложение: своя иконка, отдельное окно, без адресной строки. Скачивать ничего не нужно.</p>
    <div class="sum">
      <div><span>${isIOS ? '<b style="color:var(--acc)">iPhone / iPad</b>' : 'iPhone / iPad'}</span><span>Открой сайт в Safari → кнопка «Поделиться» □↑ → «На экран „Домой“»</span></div>
      <div><span>Android</span><span>Chrome → меню ⋮ → «Установить приложение» (или «Добавить на главный экран»)</span></div>
      <div><span>Windows / Mac</span><span>Chrome или Edge → значок ⊕ справа в адресной строке, или меню ⋮ → «Установить Starlify Wallet»</span></div>
    </div>
    <p class="muted">Кошелёк в приложении тот же, что и в браузере на этом устройстве: ничего переносить не нужно.</p>
  </div>`;
  $('#b-back').onclick = () => render(back);
};

const STARS_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="flex:none"><path d="M12 2.5l2.9 5.9 6.5 1-4.7 4.6 1.1 6.500L12 17.400l-5.8 3.100 1.1-6.500-4.700-4.600 6.500-1z" fill="#3a3a3f" stroke="#a1a1a6" stroke-width="1.5" stroke-linejoin="round"/></svg>';
V.welcome = () => {
  app.innerHTML = `<div class="view welcome">
    <div class="welcome-hero">
      <div class="preview" aria-hidden="true">
        <div class="preview-head"><span>${STAR(16)}Starlify</span>TON</div>
        <div class="preview-row"><div class="ico sm">${TON_LOGO}</div><b>Toncoin</b><small>TON</small></div>
        <div class="preview-row"><div class="ico sm">${USDT_LOGO}</div><b>Tether USD</b><small>USD₮</small></div>
      </div>
      <h1>Твой TON.<br><span>Твои ключи.</span></h1>
      <p class="muted">Ключи хранятся только на твоём устройстве, мы их не видим</p>
    </div>
    <ul class="feats">
      <li>${ic('key')}<div><b>Ключи у тебя</b><small>24 слова шифруются ПИН-кодом на устройстве</small></div></li>
      <li>${ic('layers')}<div><b>TON, USDT и NFT</b><small>Все активы сети TON в одном месте</small></div></li>
      <li>${ic('percent')}<div><b>Комиссия от 0,0005 TON</b><small>Только плата сети, без наценки</small></div></li>
      <li><a href="https://t.me/StarlifyShopBot" target="_blank" rel="noopener" style="display:contents;text-decoration:none">${STARS_ICON}<div><b>Звёзды прямо в приложении</b><small>Купить в боте @StarlifyShopBot ›</small></div></a></li>
    </ul>
    <div class="cta">
      <button class="btn primary" id="b-add">Добавить кошелёк</button>
      ${window.NativeApp || TG_INIT ? '' : '<a class="btn wide-dl" href="download.html" target="_blank" rel="noopener">Скачать приложения</a>'}
    </div>
  </div>`;
  bindInstall();
  $('#b-add').onclick = () => render('addstart');
};
V.addstart = () => {
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2 class="add-h">Добавить кошелёк</h2>
    <button type="button" class="add-card" id="b-new">${ic('wallet', 24)}<span><b>Новый кошелёк</b><small>Создать новую секретную фразу</small></span>${ic('chev', 18)}</button>
    <button type="button" class="add-card" id="b-imp">${ic('key', 24)}<span><b>У меня уже есть</b><small>Войти по секретной фразе</small></span>${ic('chev', 18)}</button>
  </div>`;
  $('#b-back').onclick = () => render('welcome');
  $('#b-new').onclick = async () => { S.newWords = await MN.generateMnemonic(); render('create'); };
  $('#b-imp').onclick = () => render('import');
};

V.create = () => {
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Секретная фраза</h2>
    <p class="muted">Это 24 слова, которые и есть твой кошелёк. Запиши их на бумагу по порядку и храни в надёжном месте.</p>
    <div class="note"><b>Никому не показывай эти слова.</b> Кто знает фразу, тот владеет деньгами. Если потеряешь фразу, восстановить кошелёк не сможет никто.</div>
    <div class="words blur" id="words">${S.newWords.map((w, i) => `<div><i>${i + 1}</i>${esc(w)}</div>`).join('')}</div>
    <button class="btn" id="b-show">Показать слова</button>
    <button class="btn" id="b-copywords" hidden>${ic('copy', 18)}Скопировать слова</button>
    <button class="btn primary" id="b-next" disabled>Я записал(а) все 24 слова</button>
  </div>`;
  $('#b-back').onclick = () => { S.newWords = null; render(S.adding ? 'wallets' : 'welcome'); };
  $('#b-show').onclick = () => {
    $('#words').classList.remove('blur'); $('#b-next').disabled = false;
    $('#b-show').hidden = true;
    $('#b-copywords').hidden = false;
  };
  $('#b-copywords').onclick = () => copySeed(S.newWords);
  $('#b-next').onclick = () => render('confirm');
};

V.confirm = () => {
  const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const idx = mix([...Array(24).keys()]).slice(0, 3).sort((a, b) => a - b);
  const row = i => {
    const right = S.newWords[i];
    const opts = mix([right, ...mix([...new Set(S.newWords)].filter(w => w !== right)).slice(0, 2)]);
    return `<div class="quiz-q" data-i="${i}"><b>Слово №${i + 1}</b><div class="quiz-opts">${opts.map(w => `<button type="button" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>`;
  };
  const backup = !!S.backup && S.backup === S.newWords;
  const leave = () => { S.newWords = null; S.backup = null; };
  app.innerHTML = `<div class="view quiz">
    <button class="back" id="b-back">${ic('back', 16)}${backup ? 'Назад' : 'К словам'}</button>
    <h2>Проверка</h2>
    <p class="muted">Выбери слова под этими номерами.</p>
    ${idx.map(row).join('')}
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-ok" disabled>Проверить</button>
  </div>`;
  $('#b-back').onclick = () => { if (!backup) return render('create'); leave(); render('phrase', true); };
  app.querySelectorAll('.quiz-q button').forEach(btn => btn.onclick = () => {
    btn.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === btn));
    $('#err').textContent = '';
    $('#b-ok').disabled = app.querySelectorAll('.quiz-q button.on').length < idx.length;
  });
  $('#b-ok').onclick = () => {
    const ok = [...app.querySelectorAll('.quiz-q')].every(q => q.querySelector('button.on').dataset.w === S.newWords[+q.dataset.i]);
    if (!ok) { $('#err').textContent = 'Слова не совпадают. Проверь, что записал(а) фразу правильно.'; return; }
    if (backup) {
      try { localStorage.setItem(bkKey(), new Date().toISOString().slice(0, 10)); } catch (e) {}
      leave(); toast('Резервная копия проверена'); return render('phrase', true);
    }
    render('setpass', { words: S.newWords, ver: 'v5R1' });
  };
};

V.import = () => {
  app.innerHTML = `<div class="view imp">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Импорт кошелька</h2>
    <p class="muted">Введи 24 слова секретной фразы через пробел. Фраза останется только в этом браузере.</p>
    <label class="field"><small class="lbl">Секретная фраза</small><textarea id="words" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="word1 word2 … word24"></textarea></label>
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-ok">Продолжить</button>
    <p class="muted">Подходят кошельки Tonkeeper, MyTonWallet, Tonhub и других: новые W5 и старые v4R2, v3R2. Версия определится сама по балансу.</p>
  </div>`;
  $('#b-back').onclick = () => render(S.adding ? 'wallets' : 'welcome');
  $('#b-ok').onclick = async () => {
    const words = $('#words').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length !== 24) { $('#err').textContent = `Нужно 24 слова, сейчас ${words.length}.`; return; }
    if (!(await MN.validateMnemonic(words))) { $('#err').textContent = 'Фраза не подходит. Проверь слова и их порядок.'; return; }
    $('#b-ok').disabled = true; $('#b-ok').textContent = 'Ищу кошелёк…';
    $('#words').value = '';
    const ver = await detectVersion(words);
    render('setpass', { words, ver });
  };
};

V.setpass = arg => {
  let before = 0;
  const words = Array.isArray(arg) ? arg : arg.words, ver = Array.isArray(arg) ? 'v5R1' : arg.ver;
  const existing = readWallets();
  const pinRec = existing && existing.list.find(x => x.kind === 'pin');
  if (pinRec && loadStore()?.kind === 'watch') { existing.active = pinRec.id; writeWallets(existing); }
  if (existing && !arg.migrate && loadStore()?.kind === 'pin') {
    return pinPad({
      title: 'Введи ПИН-код', sub: 'Новый кошелёк будет защищён тем же ПИН-кодом', throttle: true,
      back: () => render('wallets'),
      check: async pin => {
        try { (await decryptWords(pin)).fill(''); } catch (e) { return false; }
        const enc = await encryptWords(words, pin);
        enc.len = pin.length;
        resetWalletState();
        await openWallet(words, ver);
        Object.assign(enc, { kind: 'pin', pub: TW.utils.bytesToHex(S.keyPair.publicKey), ver, raw: S.raw });
        before = readWallets()?.list.length || 0;
        try { saveWalletRecord(enc, false); } catch (e) { return 'Браузер не даёт сохранить данные'; }
        words.fill(''); S.newWords = null; S.adding = false; forgetSecret();
        loadCache(); S.tab = 'tokens';
        const had = (readWallets()?.list.length || 0); afterOpen(); if (had > before) toast('Кошелёк добавлен');
        return true;
      }
    });
  }
  pinPad({
    title: arg.migrate ? 'Теперь вход по ПИН-коду' : 'Придумай ПИН-код',
    sub: '6 цифр. Нужен, чтобы открыть кошелёк и подтвердить перевод.', len: PIN_NEW,
    back: arg.migrate ? null : () => render(readWallets()?.list.length ? 'wallets' : 'welcome'),
    check: async p1 => {
      pinPad({
        title: 'Повтори ПИН-код', sub: 'Введи те же 6 цифр ещё раз.', len: PIN_NEW,
        back: () => render('setpass', arg),
        check: async p2 => {
          if (p2 !== p1) return 'ПИН-коды не совпадают';
          const enc = await encryptWords(words, p2);
          await openWallet(words, ver);
          Object.assign(enc, { kind: 'pin', len: PIN_NEW, pub: TW.utils.bytesToHex(S.keyPair.publicKey), ver, raw: S.raw });
          try { saveWalletRecord(enc, !!arg.migrate); }
          catch (e) { return 'Браузер не даёт сохранить данные (приватный режим?)'; }
          setAttempts({ n: 0, until: 0 });
          words.fill(''); S.newWords = null; forgetSecret();
          afterOpen(); toast('ПИН-код установлен');
          return true;
        }
      });
      return true;
    }
  });
};

/* смена ПИН-кода: перешифровываем все кошельки, открывающиеся старым кодом */
V.changepin = () => {
  const back = () => render('settings');
  pinPad({ title: 'Старый ПИН-код', sub: 'Введи текущий код', throttle: true, noBio: true, back,
    check: async old => {
      try { (await decryptWords(old)).fill(''); } catch (e) { return false; }
      pinPad({ title: 'Новый ПИН-код', sub: '6 цифр', len: PIN_NEW, back,
        check: async p1 => {
          pinPad({ title: 'Повтори ПИН-код', sub: 'Введи те же 6 цифр ещё раз.', len: PIN_NEW, back,
            check: async p2 => {
              if (p2 !== p1) return 'ПИН-коды не совпадают';
              const w = readWallets();
              for (const rec of w.list) {
                if (rec.kind !== 'pin') continue;
                let words; try { words = await decryptWords(old, rec); } catch (e) { continue; }
                const enc = await encryptWords(words, p2);
                // сначала убеждаемся, что новая запись открывается
                if ((await decryptWords(p2, enc)).join(' ') !== words.join(' ')) return 'Не получилось сменить ПИН-код';
                words.fill('');
                Object.assign(rec, enc, { len: PIN_NEW });
              }
              try { writeWallets(w); } catch (e) { return 'Браузер не даёт сохранить данные'; }
              window.NativeApp?.bioClear(); bioDisable();
              setAttempts({ n: 0, until: 0 }); render('settings'); toast('ПИН-код изменён');
              return true;
            } });
          return true;
        } });
      return true;
    } });
};

V.unlock = () => {
  const st = loadStore();
  if (st && st.kind === 'pin') {
    return pinPad({
      title: 'С возвращением', sub: 'Введи ПИН-код', throttle: true, bio: true,
      forgot: () => render('reset'),
      check: async pin => {
        let w;
        try { w = await decryptWords(pin); } catch (e) { return false; }
        await openWallet(w); forgetSecret(); afterOpen();
        return true;
      }
    });
  }
  // старый кошелёк с паролем: один раз входим по паролю и переходим на ПИН
  app.innerHTML = `<div class="view">
    <h1>С возвращением</h1>
    <p class="muted">Введи старый пароль один раз. После этого вход будет по ПИН-коду из 6 цифр.</p>
    <label class="field"><small class="lbl">Пароль</small><input type="password" id="p" autocomplete="current-password"></label>
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-ok">Открыть</button>
    <button class="btn danger" id="b-forgot">Забыл(а) пароль</button>
  </div>`;
  const go = async () => {
    $('#b-ok').disabled = true;
    try { const w = await decryptWords($('#p').value); render('setpass', { words: w, ver: st?.ver || 'v4R2', migrate: true }); }
    catch (e) { $('#err').textContent = 'Неверный пароль.'; $('#b-ok').disabled = false; }
  };
  $('#b-ok').onclick = go;
  $('#p').onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#p').focus();
  $('#b-forgot').onclick = () => render('reset');
};

V.reset = () => {
  const name = walletName();
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Удалить кошелёк</h2>
    <p class="muted">«${esc(name)}» на этом устройстве</p>
    <div class="note">Кошелёк исчезнет только из этого браузера, деньги останутся в блокчейне. Вернуть его можно по <b>секретной фразе</b>. Без фразы доступ к деньгам будет потерян навсегда.</div>
    <label class="warn-check"><input type="checkbox" id="c"><span>Секретная фраза у меня записана. Без неё кошелёк не вернуть.</span></label>
    <button class="btn danger" id="b-del" disabled>Удалить кошелёк</button>
  </div>`;
  $('#b-back').onclick = () => render(S.raw ? 'settings' : (loadStore() ? 'unlock' : 'welcome'));
  $('#c').onchange = e => { $('#b-del').disabled = !e.target.checked; };
  $('#b-del').onclick = async () => {
    if (!$('#c').checked) return;
    const w = readWallets();
    const left = w ? w.list.filter(x => x.id !== w.active) : [];
    try { if (S.raw) localStorage.removeItem('vxw-cache-' + S.raw); } catch (e) {}
    resetWalletState(); S.pub = null;
    if (left.length) { writeWallets({ active: left[0].id, list: left }); await switchWallet(left[0].id); toast('Кошелёк удалён'); return; }
    try { Object.keys(localStorage).filter(k => k.startsWith('vxw')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    render('welcome');
  };
};

/* ---------- список кошельков ---------- */
V.wallets = async () => {
  const w = readWallets(); if (!w) return render('welcome');
  const rows = await Promise.all(w.list.map(async rec => {
    let raw = rec.raw;
    if (!raw && rec.pub) { try { raw = (await makeWallet(rec.ver || 'v4R2', TW.utils.hexToBytes(rec.pub)).getAddress()).toString(false).toLowerCase(); } catch (e) {} }
    let bal = null;
    try { const c = JSON.parse(localStorage.getItem('vxw-cache-' + raw)); if (c) bal = c.balance; } catch (e) {}
    return { rec, addr: raw ? friendly(raw, false) : '', bal };
  }));
  if (S.view !== 'wallets') return;
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Кошельки</h2>
    <div class="wallets">${rows.map(({ rec, addr, bal }) => `
      <div class="wrow ${rec.id === w.active ? 'on' : ''}" data-id="${esc(rec.id)}">
        <button class="wpick" data-id="${esc(rec.id)}">
          ${walletAvatar(rec, 40)}
          <span class="wmid"><b>${esc(rec.name)}</b><small>${esc(short(addr))}${rec.ver ? ' · ' + (VER_NAME[rec.ver] || rec.ver) : ''}</small></span>
          <span class="wbal">${bal == null ? '' : S.hide ? '••••' : fmt(bal, 2) + ' TON'}</span>
        </button>
        <button class="wedit" data-id="${esc(rec.id)}" aria-label="Изменить">${ic('edit', 16)}</button>
      </div>`).join('')}
    </div>
    <h3 class="add-h">Добавить кошелёк</h3>
    <button class="add-card" id="b-newwallet">${ic('plus', 24)}<span><b>Новый кошелёк</b><small>Создать новую фразу из 24 слов</small></span>${ic('chev', 16)}</button>
    <button class="add-card" id="b-impwallet">${ic('key', 24)}<span><b>Существующий кошелёк</b><small>Импорт по секретной фразе из Tonkeeper, MyTonWallet и других</small></span>${ic('chev', 16)}</button>
  </div>`;
  $('#b-back').onclick = () => { const h = S.raw && hist.pop(); if (h) { goingBack = true; return render(h[0], h[1]); } render(S.raw ? 'home' : 'welcome'); };
  app.querySelectorAll('.wpick').forEach(b => b.onclick = () => { if (b.dataset.id === w.active) render('home'); else switchWallet(b.dataset.id); });
  app.querySelectorAll('.wedit').forEach(b => b.onclick = () => render('rename', b.dataset.id));
  $('#b-newwallet').onclick = async () => { S.adding = true; S.newWords = await MN.generateMnemonic(); render('create'); };
  $('#b-impwallet').onclick = () => { S.adding = true; render('import'); };
};

V.rename = (id, from) => {
  if (typeof id === 'object' && id) ({ id, from } = id);
  const w = readWallets(); const rec = w?.list.find(x => x.id === id); if (!rec) return render('wallets');
  let sticker = rec.sticker || null, color = rec.color || WCOLORS[0];
  app.innerHTML = `<div class="view send custom">
    <div class="sheet-head"><span></span><span></span><button class="round" id="b-back" aria-label="Закрыть">${ic('x', 18)}</button></div>
    <h2>Кастомизируйте свой кошелёк</h2>
    <p class="muted">Имя и значок кошелька хранятся только на этом устройстве.</p>
    <div class="rename-prev" id="prev"></div>
    <label class="field"><small class="lbl">Имя кошелька</small><input id="nm" maxlength="24" value="${esc(rec.name)}" autocomplete="off"></label>
    <div class="field"><small class="lbl">Значок</small><div class="stickers">
      <button type="button" class="st ${!sticker ? 'on' : ''}" data-st="">Аа</button>
      ${[...WICONS, ...STICKERS].map(e => `<button type="button" class="st ${sticker === e ? 'on' : ''}" data-st="${e}">${stickerHtml(e, 22)}</button>`).join('')}</div></div>
    <div class="field"><small class="lbl">Цвет</small><div class="colors">${WCOLORS.map(c => `<button type="button" class="cl ${color === c ? 'on' : ''}" data-cl="${c}" style="background:${c}" aria-label="Цвет"></button>`).join('')}</div></div>
    <button class="btn primary" id="b-save">Сохранить</button>
  </div>`;
  const prev = () => { $('#prev').innerHTML = walletAvatar({ name: $('#nm').value || rec.name, sticker, color }, 72); };
  prev();
  $('#nm').oninput = prev;
  app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { sticker = b.dataset.st || null; app.querySelectorAll('[data-st]').forEach(x => x.classList.toggle('on', x === b)); prev(); });
  app.querySelectorAll('[data-cl]').forEach(b => b.onclick = () => { color = b.dataset.cl; app.querySelectorAll('[data-cl]').forEach(x => x.classList.toggle('on', x === b)); prev(); });
  const save = () => {
    const v = $('#nm').value.trim().slice(0, 24); if (!v) return toast('Введи название');
    const w2 = readWallets(); const r2 = w2.list.find(x => x.id === id);
    if (r2) { r2.name = v; r2.sticker = sticker; r2.color = color; writeWallets(w2); }
    render(from || 'wallets');
  };
  $('#b-back').onclick = () => render(from || 'wallets');
  $('#b-save').onclick = save;
  $('#nm').onkeydown = e => { if (e.key === 'Enter') save(); };
};

const hid = s => S.hide ? '••••' : s;
/* цена и изменение за 24ч монеты другой сети: из общего списка рынка */
const CG_SYM = { BTC: 'bitcoin', LTC: 'litecoin', DOGE: 'dogecoin', ETH: 'ethereum', BNB: 'binancecoin', SOL: 'solana', TRX: 'tron' };
function coinPx(sym) {
  if (sym === 'USDT') return { p: 1, ch: null };
  const c = (S.market?.list || []).find(x => x.id === CG_SYM[sym]);
  return c && c.price ? { p: c.price, ch: c.ch } : null;
}
const chgHtml = ch => Number.isFinite(ch) ? ` <span class="chg ${ch >= 0 ? 'plus' : 'minus'}">${ch >= 0 ? '+' : '−'}${fmt(Math.abs(ch), 2)}%</span>` : '';
function otherUsd() {
  let usd = 0;
  for (const [id, sym] of CH_ROWS) { const v = CHS.v[id], px = coinPx(sym); if (v !== undefined && px) usd += Number(v) / 10 ** CHN.DEC[id] * px.p; }
  if (trxOn() && TRXS.ok) { const t = coinPx('TRX'); if (t) usd += Number(TRXS.trx) / 1e6 * t.p; usd += Number(TRXS.usdt) / 1e6; }
  return usd;
}
function portfolio() {
  let usd = S.balance * (S.rate.usd || 0);
  usd += otherUsd();
  for (const j of S.jettons) { const p = j.price?.prices?.USD; if (p) usd += Number(j.balance) / 10 ** (j.jetton.decimals ?? 9) * p; }
  return { usd, uah: S.rate.usd ? usd / S.rate.usd * S.rate.uah : 0 };
}
function agoText() {
  if (!S.updated) return '';
  const s = Math.round((Date.now() - S.updated) / 1000);
  return s < 10 ? 'только что' : s < 60 ? `${s} сек назад` : `${Math.round(s / 60)} мин назад`;
}

function renderHome() {
  if (S.banned) return V.banned();
  // повторная отрисовка того же экрана: без анимации и без прыжка прокрутки
  const again = S.view === 'home' && !!document.querySelector('#app .balance');
  const y = again ? scrollY : 0;
  S.view = 'home'; S.viewArg = undefined; hist.length = 0;
  if (again) { document.body.classList.add('still'); document.body.classList.remove('nav', 'navb'); }
  const pf = portfolio(), test = S.net === 'testnet';
  const big = !S.loaded ? '…' : test || !pf.uah ? money(S.balance, 4, 'TON') : money(pf.uah, 2, SIGN);
  const sub = !S.loaded ? '' : test ? 'тестовые TON, без стоимости' : `${fmt(S.balance)} TON · $${fmt(pf.usd, 2)}`;
  const ch = S.change24 != null && !test ? `<span class="chg ${S.change24 >= 0 ? 'plus' : 'minus'}">${S.change24 >= 0 ? '+' : '−'}${fmt(Math.abs(S.change24), 2)}% за 24ч</span>` : '';
  if (S.tab === 'market') S.tab = 'tokens';
  const main = S.tab === 'tokens';
  const act = (id, icon, name) => `<button class="act" id="${id}"><b>${ic(icon, 24)}</b>${name}</button>`;
  const usd = !S.loaded ? '…' : test || !pf.usd ? money(S.balance, 4, 'TON') : money(pf.usd, 2, '$');
  const under = !S.loaded || test || !pf.uah ? '' : `≈ ${fmt(pf.uah, 2)} ${SIGN}`;
  const own = main ? (S.nfts || []).map((n, i) => [n, i]).filter(([n]) => !isScamNft(n) && nftImg(n)).slice(0, matchMedia('(min-width:960px)').matches ? 60 : 6) : [];
  const top = (id, icon, name) => `<button type="button" class="t-ico" id="${id}" aria-label="${name}">${ic(icon, 26)}</button>`;
  app.innerHTML = `<div class="view mono${main ? '' : ' sub'}">
    <div class="hero">
      <span class="hero-ico l">${top('b-link', 'scan', 'Подключить сайт')}</span><span class="hero-ico r">${top('b-ref', 'refresh', 'Обновить')}</span>
      <div class="balance">
        <div class="hero-line"><button class="addr-chip" id="b-addr">${esc(short(S.addr))}${ic('copy', 14)}</button><em>${S.ver === 'v5R1' ? 'W5' : esc(VER_NAME[S.ver] || 'TON')}</em></div>
        <button type="button" class="amt" id="b-hide" aria-label="Скрыть или показать баланс">${S.hide && S.loaded ? '••••' : usd}</button>
        <div class="fiat">${hid(under)} ${ch}</div>
      </div>
      <div class="actions">${act('b-send', 'up', 'Отправить')}${act('b-recv', 'down', 'Получить')}${act('b-swap', 'updown', 'Обмен')}${act('b-hist', 'clock', 'История')}</div>
    </div>
    <small class="ago" id="ago">${agoText()}</small>

    <section class="panel">${main ? '<header><h3>Активы</h3></header>' : ''}<div class="list" id="list"></div></section>
    ${main ? `<section class="panel"><header><h3>Операции</h3><button type="button" data-t="history">Все ›</button></header><div class="list" id="ops">${opsPreview()}</div></section>` : ''}
    ${own.length ? `<button type="button" class="sec" data-t="nft">NFT · ${(S.nfts || []).filter(n => !isScamNft(n)).length} ›</button><div class="coll">${own.map(([n, i]) => `<button type="button" data-own="${i}"><img src="${nftImg(n)}" alt=""><span>${esc(n.metadata?.name || n.dns || 'NFT')}</span></button>`).join('')}</div>` : ''}
  </div>`;
  $('#b-link').onclick = () => WIDE.matches && !window.NativeApp?.decodeQR && !('BarcodeDetector' in window) ? render('tcLink') : openScanner(handleScan);
  app.querySelectorAll('[data-own]').forEach(b => b.onclick = () => render('nft', +b.dataset.own));
  if (main && !test) showApy();
  fitOps();
  app.querySelectorAll('#ops .item.ev').forEach(el => el.onclick = () => render('tx', S.events[+el.dataset.i]));
  $('#b-hist').onclick = () => { S.tab = 'history'; renderHome(); scrollTo(0, 0); };
  $('#b-addr').onclick = () => copy(S.addr, 'Адрес скопирован');
  $('#b-send').onclick = () => { S.draft = null; S.pickKeep = null; render('sendpick'); };
  $('#b-recv').onclick = () => render('receive');
  $('#b-swap').onclick = () => { S.swap = null; render('swap'); };
  $('#b-hide').onclick = () => { S.hide = !S.hide; try { localStorage.setItem('vxw-hide', S.hide ? '1' : '0'); } catch (e) {} renderHome(); };
  $('#b-ref').onclick = async e => { e.currentTarget.classList.add('spinning'); await refresh(); };
  app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; renderHome(); scrollTo(0, 0); });
  mountDock(S.tab);
  if (S.tab === 'market') S.tab = 'tokens';
  document.documentElement.dataset.tab = S.tab;
  $('#list').innerHTML = S.tab === 'tokens' ? tokensHtml() : S.tab === 'nft' ? nftHtml() : historyHtml();
  if (again) scrollTo(0, y);
  if (S.tab === 'tokens') loadMarket();
  if (S.tab === 'tokens') chnLoad();
  if (S.tab === 'tokens' && trxOn() && trxAddr() && !TRXS.ok && !TRXS.loading) { TRXS.loading = true; tronLoad().finally(() => { TRXS.loading = false; if (S.view === 'home' && S.tab === 'tokens' && TRXS.ok) renderHome(); }); }
  app.querySelectorAll('.item.tap').forEach(el => {
    const k = el.dataset.asset ? 'asset:' + el.dataset.asset : el.dataset.chn ? 'chn:' + el.dataset.chn : el.dataset.tron ? 'tron:' + el.dataset.tron : null;
    if (!k || k.startsWith('asset:mkt:')) return;
    let t = 0; const stop = () => clearTimeout(t);
    el.addEventListener('pointerdown', () => { stop(); t = setTimeout(() => { el._lp = 1; if (navigator.vibrate) navigator.vibrate(12); toggleRowPin(k); }, 550); });
    ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(ev => el.addEventListener(ev, stop));
    el.addEventListener('contextmenu', e => { e.preventDefault(); stop(); toggleRowPin(k); });
  });
  app.querySelectorAll('.item.tap').forEach(el => el.onclick = () => {
    if (el._lp) { el._lp = 0; return; }
    if (el.dataset.usdt) return render('usdt');
    if (el.dataset.tron) return render(el.dataset.tron === 'TRX' ? 'trxcoin' : 'usdt');
    if (el.dataset.chn) return render('chncoin', el.dataset.chn);
    S.draft = null;
    render('asset', el.dataset.asset);
  });
  const mg = $('#b-manage');
  if (mg) mg.onclick = () => render('manage');
  const z = $('#b-zero');
  if (z) z.onclick = () => { S.hideZero = !S.hideZero; try { localStorage.setItem('vxw-hidezero', S.hideZero ? '1' : '0'); } catch (e) {} renderHome(); };
  app.querySelectorAll('.item.ev').forEach(el => el.onclick = () => render('tx', S.events[+el.dataset.i]));
  app.querySelectorAll('#list [data-nft]').forEach(el => el.onclick = () => render('nft', +el.dataset.nft));
  const nr = $('#b-nftrecv'); if (nr) nr.onclick = () => $('#b-recv').click();
  const ns = $('#b-nftsend'); if (ns) ns.onclick = () => render('nftPick');
  bindHistoryTools();
}
V.home = renderHome;
function filterEvents() {
  const q = (S.evQuery || '').trim().toLowerCase();
  let day = null, any = false;
  const close = () => { if (day) day.hidden = !any; };
  document.querySelectorAll('.day, .item.ev').forEach(el => {
    if (el.classList.contains('day')) { close(); day = el; any = false; return; }
    el.hidden = !!q && !el.textContent.toLowerCase().includes(q);
    if (!el.hidden) any = true;
  });
  close();
}
/* на компьютере операций ровно столько, сколько влезает до низа левой колонки */
function fitOps() {
  const box = document.getElementById('ops');
  if (!box || !matchMedia('(min-width:960px)').matches) return;
  requestAnimationFrame(() => {
    const rows = [...box.querySelectorAll('.item.ev')];
    rows.forEach(r => { r.hidden = false; });
    while (rows.length > 3 && box.scrollHeight > box.clientHeight + 1) rows.pop().hidden = true;
  });
}
addEventListener('resize', fitOps);
function opsPreview() {
  const box = document.createElement('div'), q = S.evQuery, f = S.evFilter;
  S.evFilter = '';
  box.innerHTML = historyHtml();
  S.evFilter = f; S.evQuery = q;
  const rows = [...box.querySelectorAll('.item.ev')].slice(0, matchMedia('(min-width:960px)').matches ? 15 : 3);
  return rows.length ? rows.map(r => r.outerHTML).join('') : `<div class="empty">${S.loaded ? 'Пока нет операций' : 'Загружаю…'}</div>`;
}
/* ставка стейкинга рядом с TON */
async function showApy() {
  await 0; // список на главной заполняется сразу после вызова
  try { if (!S.apy) S.apy = (await get('/v2/staking/pool/EQCkWxfyhAkim3g2DjKQQg8T5P4g-Q1-K_jErGcDJZ4i-vqR')).pool.apy; } catch (e) { return; }
  const name = document.querySelector('#app .keep #list .item .mid b');
  if (S.apy && name && !name.querySelector('.apy')) name.insertAdjacentHTML('beforeend', `<span class="apy">${fmt(S.apy, 1)}% APY</span>`);
}
const DOCK = [['tokens', 'wallet', 'Кошелёк'], ['history', 'clock', 'Операции'], ['nft', 'gem', 'NFT'], ['set', 'settings', 'Ещё']];
function mountDock(active) {
  const view = app.querySelector('.view'); if (!view) return;
  const to = Math.max(0, DOCK.findIndex(d => d[0] === active)), from = S.dockAt ?? to;
  view.classList.add('has-dock');
  view.insertAdjacentHTML('beforeend', `<nav class="dock"><div class="pill-nav" style="--at:${from}"><i class="glide"></i>${DOCK.map(([k, i, n], x) => `<button type="button" data-dock="${k}" class="${x === to ? 'on' : ''}">${ic(i, 22)}<span>${n}</span></button>`).join('')}</div></nav>`);
  const nav = view.querySelector('.pill-nav');
  if (from !== to) { nav.dataset.dir = to > from ? 'r' : 'l'; view.classList.add('from-' + nav.dataset.dir); nav.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => nav.style.setProperty('--at', to))); }
  S.dockAt = to;
  nav.querySelectorAll('[data-dock]').forEach(b => b.onclick = () => {
    const k = b.dataset.dock;
    if (k === active && !(k === 'set' && S.setPage)) return scrollTo({ top: 0, behavior: 'smooth' });
    if (k === 'set') { S.setPage = ''; render('settings'); } else { S.tab = k; renderHome(); }
    scrollTo(0, 0);
  });
}
/* фото кошелька: обрезаем в квадрат 192px и храним на устройстве */
function setPhoto(photo) {
  const w = readWallets(); const rec = w?.list.find(x => x.id === w.active); if (!rec) return;
  if (photo) rec.photo = photo; else delete rec.photo;
  try { writeWallets(w); } catch (e) { return toast('Не получилось сохранить фото'); }
  render('settings');
}
function pickPhoto() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => {
    const file = inp.files?.[0]; if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), side = Math.min(img.width, img.height);
      c.width = c.height = 192;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 192, 192);
      URL.revokeObjectURL(url); setPhoto(c.toDataURL('image/jpeg', .85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Это не картинка'); };
    img.src = url;
  };
  inp.click();
}
function openStake() { S.swap = { from: 'TON', to: POPULAR.find(t => t.symbol === 'tsTON').id, amount: '', slip: 0.01, stake: true }; render('swap'); }
window.appBack = () => {
  if (closeScanner()) return true;
  const picker = document.getElementById('picker');
  if (picker && !picker.hidden) { picker.hidden = true; return true; }
  const warn = document.querySelector('#app .warn-back');
  if (warn) { warn.remove(); return true; }
  if (document.querySelector('#app .spin') && S.view !== 'home') return true; // идёт отправка
  if (S.view === 'home') {
    if (S.tab === 'tokens') return false;
    S.tab = 'tokens'; renderHome(); scrollTo(0, 0); return true;
  }
  const b = document.querySelector('#app #b-back, #app .back, #app #b-home, #app #b-no');
  if (b) { b.click(); return true; }
  return false;
};
function guardScreen() {
  const on = (!!document.querySelector('#app .pin-view, #app .words, #app textarea#p, #app input#p, #app textarea#words') || ['confirm', 'import', 'create', 'phrase'].includes(S.view));
  if (on !== guardScreen.on) { guardScreen.on = on; window.NativeApp?.setSecure?.(on); }
}
new MutationObserver(guardScreen).observe(document.getElementById('app'), { childList: true, subtree: true });
function bindHistoryTools() {
  const qi = $('#ev-q');
  if (qi) { qi.oninput = () => { S.evQuery = qi.value; filterEvents(); }; filterEvents(); }
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { S.evFilter = b.dataset.f; lastSig = ''; if (S.view === 'asset') render('asset', S.assetId); else renderHome(); });
  const sc = $('#b-scam');
  if (sc) sc.onclick = () => { S.hideScam = !S.hideScam; try { localStorage.setItem('vxw-hidescam', S.hideScam ? '1' : '0'); } catch (e) {} lastSig = ''; if (S.view === 'asset') render('asset', S.assetId); else renderHome(); };
  const mb = $('#b-more');
  if (mb) mb.onclick = () => { mb.textContent = 'Загружаю…'; loadMoreEvents(); };
}
setInterval(() => { const a = document.getElementById('ago'); if (a) a.textContent = agoText(); }, 5000);

function tokenRow({ asset, logo, name, verified, scam, sub, amount, symbol, usdLine, zero }) {
  return `<div class="item tap${zero ? ' zero' : ''}${scam ? ' scam' : ''}" data-asset="${esc(asset)}"><div class="ico">${logo}</div>
    <div class="mid"><b>${esc(name)}${scam ? SCAM_TAG : ''}${verified ? `<span class="ok" title="Проверенный токен">${ic('check', 14)}</span>` : ''}</b><small>${sub}</small></div>
    <div class="right">${hid(fmtAmt(amount))} ${esc(symbol.length > 10 ? symbol.slice(0, 9) + '…' : symbol)}<small>${usdLine}</small></div></div>`;
}
/* закрепление монет: долгое нажатие на строку (на компьютере правая кнопка) */
const rowPinKey = h => { const m = /data-(asset|chn|tron)="([^"]*)"/.exec(h); return m && !m[2].startsWith('mkt:') ? m[1] + ':' + m[2] : null; };
const getRowPins = () => { try { const p = JSON.parse(localStorage.getItem('vxw-pins')); return Array.isArray(p) ? p : []; } catch (e) { return []; } };
function toggleRowPin(k) {
  const p = getRowPins(), i = p.indexOf(k);
  if (i >= 0) p.splice(i, 1); else p.unshift(k);
  try { localStorage.setItem('vxw-pins', JSON.stringify(p.slice(0, 12))); } catch (e) {}
  toast(i >= 0 ? 'Откреплено' : 'Закреплено вверху');
  renderHome();
}
const isUsdtRow = h => h.includes(`data-asset="${POPULAR[0].id}"`) || h.includes('data-tron="USDT"') || /data-chn="\w+_USDT"/.test(h);
function usdtNets() {
  const off = getRowHidden(), out = [];
  const j = S.jettons.find(x => x.jetton.address === POPULAR[0].id);
  out.push({ net: 'ton', name: 'TON', key: 'asset:' + POPULAR[0].id, bal: j ? Number(j.balance) / 1e6 : 0 });
  if (trxOn() && trxAddr()) out.push({ net: 'trc', name: 'TRON (TRC20)', key: 'tron:USDT', bal: TRXS.ok ? Number(TRXS.usdt) / 1e6 : 0 });
  if (chnAddrs()) for (const [id, sym, sub2, net] of CH_ROWS) if (sym === 'USDT') out.push({ net, name: sub2, key: 'chn:' + id, id, bal: CHS.v[id] === undefined ? 0 : Number(CHS.v[id]) / 10 ** CHN.DEC[id] });
  return out.filter(x => !off.includes(x.key));
}
V.usdt = () => {
  const nets = usdtNets(), total = nets.reduce((a, n) => a + n.bal, 0);
  const tile = (tid, icon, text) => `<button type="button" class="tile" id="${tid}">${ic(icon, 20)}<span>${text}</span></button>`;
  app.innerHTML = `<div class="view coin2">${tronHeader('USDT')}
    <p class="coin-net">Все сети</p>
    <div class="ico coin-ico">${USDT_LOGO}</div>
    <div id="pchart"></div>
    <h3 class="coin-h">Ваш баланс</h3>
    <div class="coin-card">
      <div class="coin-row"><div class="ico">${USDT_LOGO}</div><div><b class="coin-bal">${hid(fmtAmt(total))} <span>USDT</span></b><small>Всего в ${nets.length} ${nets.length === 1 ? 'сети' : 'сетях'}</small></div></div>
      ${nets.map((n, i) => `<button type="button" class="coin-row" data-n="${i}"><div class="ico">${(CH_NET[n.net] || CH_NET.ton).logo()}</div><div><b>${hid(fmtAmt(n.bal))} USDT</b><small>${esc(n.name)}</small></div></button>`).join('')}
    </div>
    <div class="tiles three">${tile('u-send', 'up', 'Отправить')}${tile('u-recv', 'down', 'Получить')}${tile('u-nets', 'copy', 'Адреса')}</div>
    <div id="coin-info"></div>
    ${coinLinks('tether')}</div>`;
  $('#b-back').onclick = () => renderHome();
  $('#u-recv').onclick = $('#u-nets').onclick = () => render('rcvnet', 'USDT');
  $('#u-send').onclick = () => render('sendpick', 'USDT');
  app.querySelectorAll('[data-n]').forEach(el => el.onclick = () => {
    const n = nets[+el.dataset.n];
    if (n.net === 'ton') render('asset', POPULAR[0].id); else if (n.net === 'trc') render('tron'); else render('chncoin', n.id);
  });
  priceChart($('#pchart'), 'tether');
  coinOverview($('#coin-info'), 'tether');
  coinColumns();
};
const getRowHidden = () => { try { const p = JSON.parse(localStorage.getItem('vxw-hidden')); return Array.isArray(p) ? p : []; } catch (e) { return []; } };
function tokensHtml(all) {
  const rows = [];
  const tonUsd = S.balance * (S.rate.usd || 0);
  const chg = S.change24 != null ? ` <span class="chg ${S.change24 >= 0 ? 'plus' : 'minus'}">${S.change24 >= 0 ? '+' : '−'}${fmt(Math.abs(S.change24), 2)}%</span>` : '';
  rows.push(tokenRow({ asset: 'TON', logo: TON_LOGO, name: 'Toncoin', verified: false, sub: (S.rate.usd ? '$' + fmt(S.rate.usd, 3) : 'TON') + chg,
    amount: S.balance, symbol: 'TON', usdLine: tonUsd ? hid('$' + fmt(tonUsd, 2)) : '', zero: !S.balance }));
  const held = new Set();
  for (const j of S.jettons) {
    if (S.hideScam && isScamJetton(j)) continue;
    const d = j.jetton.decimals ?? 9, amt = Number(j.balance) / 10 ** d, usd = j.price?.prices?.USD;
    const img = safeImg(j.jetton.image), raw = String(j.jetton.address).toLowerCase(); held.add(raw);
    const pop = POPULAR.find(t => t.id === raw);
    rows.push(tokenRow({ asset: j.jetton.address, logo: pop?.logo ? pop.logo() : img ? `<img src="${img}" alt="" loading="lazy">` : esc((j.jetton.symbol || '?')[0]),
      name: j.jetton.name, verified: j.jetton.verification === 'whitelist', scam: isScamJetton(j), sub: usd ? '$' + fmt(usd, usd < 0.01 ? 6 : 3) : esc(j.jetton.symbol),
      amount: amt, symbol: j.jetton.symbol, usdLine: usd ? hid('$' + fmt(amt * usd, 2)) : '' }));
  }
  if (!S.hideZero) for (const t of POPULAR) {
    if (held.has(t.id)) continue;
    const usd = S.prices?.[t.id];
    rows.push(tokenRow({ asset: t.id, logo: t.logo ? t.logo() : S.popImg[t.id] ? `<img src="${safeImg(S.popImg[t.id])}" alt="" loading="lazy">` : esc(t.symbol[0]), name: t.name, verified: true,
      sub: usd ? '$' + fmt(usd, usd < 0.01 ? 6 : 3) : esc(t.symbol), amount: 0, symbol: t.symbol, usdLine: '', zero: true }));
  }
  const visible = S.hideZero ? rows.filter(r => !r.includes(' zero"')) : rows;
  if (trxOn()) {
    const ok = TRXS.ok, hasAddr = !!trxAddr();
    const mk = (logo, name, sub, units, sym, zero) => `<div class="item tap${zero ? ' zero' : ''}" data-tron="${sym}"><div class="ico">${logo}</div><div class="mid"><b>${name}</b><small>${(() => { const px = coinPx(sym); return px && sym === 'TRX' ? '$' + fmt(px.p, 4) + chgHtml(px.ch) + ' · ' : ''; })()}${sub}</small></div><div class="right">${hasAddr && ok ? hid(fmtAmt(Number(units) / 1e6)) + ' ' + sym : hasAddr ? '…' : 'Открыть'}<small>${hasAddr && ok && units ? (() => { const px = coinPx(sym); return px ? hid('$' + fmt(Number(units) / 1e6 * px.p, 2)) : ''; })() : ''}</small></div></div>`;
    for (const [logo, name, sub, units, sym] of [[TRON_LOGO, 'TRX', 'Tron', TRXS.trx, 'TRX'], [USDT_LOGO, 'USDT', 'TRC20 · сеть TRON', TRXS.usdt, 'USDT']]) {
      const zero = !hasAddr || !ok || units === 0n;
      if (S.hideZero && zero) continue;
      visible.push(mk(logo, name, sub, units, sym, zero));
    }
  }
  visible.push(...chnRowsHtml(S.hideZero));
  // USDT одной строкой; сети и их балансы раздельно на экране монеты
  if (!all) {
    const nets = usdtNets();
    if (nets.length > 1) {
      for (let i = visible.length - 1; i >= 0; i--) if (isUsdtRow(visible[i])) visible.splice(i, 1);
      const total = nets.reduce((n, x) => n + x.bal, 0);
      if (!S.hideZero || total > 0) visible.splice(1, 0, `<div class="item tap${total ? '' : ' zero'}" data-usdt="1"><div class="ico">${USDT_LOGO}</div><div class="mid"><b>USDT</b><small>Tether</small></div><div class="right">${hid(fmtAmt(total))} USDT<small>${total ? hid('$' + fmt(total, 2)) : ''}</small></div></div>`);
    }
  }
  const off = getRowHidden();
  if (!all && off.length) for (let i = visible.length - 1; i >= 0; i--) if (off.includes(rowPinKey(visible[i]))) visible.splice(i, 1);
  const pins = getRowPins();
  if (pins.length) {
    const rank = h => { const k = rowPinKey(h); return k && pins.includes(k) ? pins.indexOf(k) : 999; };
    visible.sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < visible.length; i++) if (rank(visible[i]) < 999) visible[i] = visible[i].replace('class="item tap', 'class="item tap pinned');
  }
  if (all) return visible.join('');
  return `<div class="list-head"><span>Активы</span><span class="head-tools"><button id="b-zero">${S.hideZero ? 'Показать нулевые' : 'Скрыть нулевые'}</button><button id="b-manage">Управление</button></span></div>`
    + (visible.length ? visible.join('') : '<div class="empty">Пока пусто. Нажми «Получить», чтобы пополнить кошелёк</div>')
    + (S.hideZero ? '' : marketHtml());
}

/* ---------- рынок: курсы монет других сетей (только просмотр) ---------- */
const MARKET_IDS = ['bitcoin', 'ethereum', 'solana', 'binancecoin', 'tron', 'dogecoin', 'litecoin'];
S.market = (() => { try { return JSON.parse(localStorage.getItem('vxw-market')) || null; } catch (e) { return null; } })();
async function loadMarket() {
  if (S.market && Date.now() - S.market.at < 60000) return;
  try {
    const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${MARKET_IDS.join(',')}&price_change_percentage=24h`);
    if (!r.ok) throw 0;
    const list = (await r.json()).map(c => ({ id: c.id, name: c.name, symbol: String(c.symbol || '').toUpperCase(), image: c.image, price: c.current_price, ch: c.price_change_percentage_24h }));
    list.sort((a, b) => MARKET_IDS.indexOf(a.id) - MARKET_IDS.indexOf(b.id));
    S.market = { at: Date.now(), list };
    try { localStorage.setItem('vxw-market', JSON.stringify(S.market)); } catch (e) {}
    if (S.view === 'home' && S.tab === 'tokens') renderHome();
  } catch (e) {}
}
function marketHtml() {
  return (S.market?.list || []).map(c => {
    const img = safeImg(c.image);
    const ch = Number.isFinite(c.ch) ? ` <span class="chg ${c.ch >= 0 ? 'plus' : 'minus'}">${c.ch >= 0 ? '+' : '−'}${fmt(Math.abs(c.ch), 2)}%</span>` : '';
    return tokenRow({ asset: 'mkt:' + c.id, logo: img ? `<img src="${img}" alt="" loading="lazy">` : esc(c.symbol[0] || '?'), name: c.name, verified: false,
      sub: '$' + fmt(c.price, c.price < 1 ? 4 : 2) + ch, amount: 0, symbol: c.symbol, usdLine: '', zero: true });
  }).join('');
}

function nftImg(n, res = '500x500') {
  const pr = (n.previews || []).find(p => p.resolution === res) || (n.previews || [])[0];
  return safeImg(pr?.url);
}
/* картинка на кнопке NFT: первая своя NFT, пока их нет — нарисованная */
function nftThumb() {
  const own = (S.nfts || []).find(n => !isScamNft(n) && nftImg(n, '100x100'));
  return own ? `<img class="nft-thumb" src="${nftImg(own, '100x100')}" alt="">`
    : '<svg class="i" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M8 9l4 12 4-12M8 9l4-6 4 6"/></svg>';
}
function nftHtml() {
  if (!S.loaded) return '<div class="empty">Загружаю…</div>';
  if (!S.nfts.length) return `<div class="nft-empty">
    <span class="nft-ico">${ic('gem', 36)}</span>
    <h3>NFT пока нет</h3><p>Здесь появятся твои картинки, подарки и юзернеймы</p>
    <button type="button" class="btn primary" id="b-nftrecv">Получить NFT</button></div>`;
  return `<div class="list-head"><span>NFT · ${S.nfts.length}</span></div>
  <div class="nfts">${S.nfts.map((n, i) => {
    if (S.hideScam && isScamNft(n)) return '';
    const img = nftImg(n);
    return `<button class="nft${isScamNft(n) ? ' scam' : ''}" data-nft="${i}">${isScamNft(n) ? `<span class="nft-scam">${SCAM_TAG}</span>` : ''}
      <div class="nft-img">${img ? `<img src="${img}" alt="" loading="lazy">` : ic('image', 24)}</div>
      <b>${esc(n.metadata?.name || n.dns || 'Без названия')}</b><small>${esc(n.collection?.name || 'Без коллекции')}</small></button>`;
  }).join('')}</div>
  <button type="button" class="btn nft-send" id="b-nftsend">${ic('send', 18)}Отправить NFT</button>`;
}

/* ---------- NFT: просмотр и отправка ---------- */
const NFT_GAS = '0.05';   // уходит на газ передачи NFT, неизрасходованное возвращается
V.nft = i => {
  const n = S.nfts[+i]; if (!n) return render('home');
  const img = nftImg(n, '1500x1500') || nftImg(n);
  const host = 'https://tonviewer.com/';
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <div class="nft-big">${img ? `<img src="${img}" alt="">` : ic('image', 48)}</div>
    <div><h2>${esc(n.metadata?.name || n.dns || 'Без названия')}</h2><p class="muted">${esc(n.collection?.name || 'Без коллекции')}</p></div>
    ${n.metadata?.description ? `<p class="muted">${esc(String(n.metadata.description).slice(0, 400))}</p>` : ''}
    <button class="btn primary" id="b-send">${ic('send', 18)}Отправить NFT</button>
    <a class="btn" href="${host}${esc(n.address)}" target="_blank" rel="noopener noreferrer">${ic('ext', 16)}Открыть в обозревателе</a>
  </div>`;
  $('#b-back').onclick = () => { S.tab = 'nft'; render('home'); };
  $('#b-send').onclick = () => { S.draft = { kind: 'nft', idx: +i }; render('nftSend'); };
};
V.nftPick = () => {
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Какой NFT отправить</h2>
    ${S.nfts.length ? `<div class="nfts">${S.nfts.map((n, i) => { const img = nftImg(n); return `<button class="nft" data-nft="${i}">
      <div class="nft-img">${img ? `<img src="${img}" alt="" loading="lazy">` : ic('image', 24)}</div>
      <b>${esc(n.metadata?.name || n.dns || 'Без названия')}</b><small>${esc(n.collection?.name || 'Без коллекции')}</small></button>`; }).join('')}</div>`
      : '<div class="empty">На этом кошельке нет NFT</div>'}
  </div>`;
  $('#b-back').onclick = () => { S.tab = 'nft'; render('home'); };
  app.querySelectorAll('[data-nft]').forEach(b => b.onclick = () => { S.draft = { kind: 'nft', idx: +b.dataset.nft }; render('nftSend'); });
};
V.nftSend = () => {
  const d = S.draft || {}; const n = S.nfts[d.idx]; if (!n) return render('home');
  const img = nftImg(n);
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Отправить NFT</h2>
    <div class="nft-row"><div class="nft-thumb">${img ? `<img src="${img}" alt="">` : ic('image', 20)}</div>
      <div><b>${esc(n.metadata?.name || n.dns || 'Без названия')}</b><small>${esc(n.collection?.name || 'Без коллекции')}</small></div></div>
    <label class="field"><small class="lbl">Адрес получателя <button type="button" id="b-paste">вставить</button></small><input id="to" value="${esc(d.to || '')}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="UQ… или EQ…"></label>
    ${recents().length ? `<div class="recents"><small class="lbl">Недавние</small>${recents().map(r => `<button type="button" class="chip-btn" data-to="${esc(r.addr)}">${esc(r.name)}</button>`).join('')}</div>` : ''}
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-next">Далее</button>
  </div>`;
  $('#b-back').onclick = () => render('nft', d.idx);
  app.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { $('#to').value = b.dataset.to; });
  $('#b-paste').onclick = async () => { try { $('#to').value = (await navigator.clipboard.readText()).trim(); } catch (e) { toast('Браузер не дал прочитать буфер. Вставь вручную'); } };
  $('#b-next').onclick = () => {
    const to = $('#to').value.trim(), err = m => { $('#err').textContent = m; };
    if (!TW.utils.Address.isValid(to)) return err('Неверный адрес. Проверь, что это адрес в сети TON');
    const A = new TW.utils.Address(to);
    if (A.isUserFriendly && A.isTestOnly) return err('Это адрес тестовой сети');
    if (A.toString(false).toLowerCase() === S.raw) return err('Это твой собственный адрес');
    if (S.balance < +NFT_GAS) return err(`Нужно хотя бы ${NFT_GAS} TON на газ. Неиспользованное вернётся`);
    const name = n.metadata?.name || n.dns || 'NFT';
    S.draft = { kind: 'nft', idx: d.idx, nft: n.address, name, to, attach: NFT_GAS, doneText: `«${name}» отправлен на ${short(to)}` };
    render('nftConfirm');
  };
};
V.nftConfirm = () => {
  const d = S.draft; const n = S.nfts[d.idx]; if (!n) return render('home');
  const img = nftImg(n);
  const uah = v => S.rate.uah ? ` (≈ ${fmt(v * S.rate.uah, 2)} ${SIGN})` : '';
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Изменить</button>
    <div class="tx-head"><div class="nft-thumb lg">${img ? `<img src="${img}" alt="">` : ic('image', 28)}</div>
      <div class="tx-amt">${esc(d.name)}</div><p class="muted">на ${esc(short(d.to))}</p></div>
    <div class="sum">
      <div><span>NFT</span><span>${esc(d.name)}</span></div>
      <div><span>Коллекция</span><span>${esc(n.collection?.name || '—')}</span></div>
      <div><span>Кому</span><span>${esc(d.to)}</span></div>
      <div><span>Комиссия сети</span><span id="fee">считаю…</span></div>
      <div><span>Резерв на газ</span><span>${NFT_GAS} TON, неиспользованное вернётся</span></div>
      <div><span>Комиссия Starlify</span><span>0 TON</span></div>
    </div>
    <div class="note">Передачу NFT <b>нельзя отменить</b>. Проверь адрес получателя</div>
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-go">Отправить NFT</button>
  </div>`;
  $('#b-back').onclick = () => render('nftSend');
  estimateFee(d).then(fee => { if (S.view === 'nftConfirm') $('#fee').textContent = `${fmt(fee, 6)} TON${uah(fee)}`; })
    .catch(() => { if (S.view === 'nftConfirm') $('#fee').textContent = 'не удалось рассчитать'; });
  $('#b-go').onclick = () => pinPad({
    title: 'Подтверди отправку NFT', sub: `${d.name} → ${short(d.to)}`, throttle: true,
    back: () => render('nftConfirm'),
    check: async pin => {
      let kp;
      try { const w = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(w); w.fill(''); } catch (e) { return false; }
      sendNow(kp.secretKey); return true;
    }
  });
};
async function buildNftTransfer(d, secretKey, seqno) {
  const C = TW.boc.Cell, body = new C();
  body.bits.writeUint(0x5fcc3d14, 32);                 // nft transfer
  body.bits.writeUint(0, 64);                          // query_id
  body.bits.writeAddress(new TW.utils.Address(d.to));  // новый владелец
  body.bits.writeAddress(S.addrObj);                   // сдача газа возвращается мне
  body.bits.writeBit(0);                               // без custom_payload
  body.bits.writeCoins(new TW.utils.BN(1));            // 1 нанотон: уведомление новому владельцу
  body.bits.writeBit(0);                               // пустой forward_payload
  const item = new TW.utils.Address(d.nft).toString(true, true, true, false);
  return S.wallet.methods.transfer({ secretKey, toAddress: item, amount: TW.utils.toNano(NFT_GAS), seqno, payload: body, sendMode: 3 }).getQuery();
}

/* ---------- TON Connect: подключение к сайтам (Fragment, getgems и др.) ----------
   Протокол v2: сайт показывает ссылку с его публичным ключом и запросом, кошелёк отвечает
   зашифрованными (nacl box) сообщениями через HTTP-мост. Ключи кошелька никуда не уходят. */
const NACL = TW.utils.nacl;
const hexOf = u8 => TW.utils.bytesToHex(u8), fromHex = h => TW.utils.hexToBytes(h);
function bridgeFor(link) {
  let h = ''; try { h = new URL(link.replace(/^tc:\/\//, 'https://tc.local/')).host; } catch (e) {}
  if (/(^|\.)t\.me$|walletbot\.me$/.test(h)) return 'https://walletbot.me/tonconnect-bridge/bridge';
  if (/mytonwallet/.test(h)) return 'https://tonconnectbridge.mytonwallet.org/bridge';
  return 'https://bridge.tonapi.io/bridge';
}
const tcKey = () => 'vxw-tc-' + (readWallets()?.active || '');
function tcSessions() { try { return JSON.parse(localStorage.getItem(tcKey())) || []; } catch (e) { return []; } }
function tcSave(list) { try { localStorage.setItem(tcKey(), JSON.stringify(list)); } catch (e) {} }
function tcParse(link) {
  link = String(link || '').trim();
  let q;
  try { q = new URL(link.replace(/^tc:\/\//, 'https://tc.local/')).searchParams; } catch (e) { throw new Error('Это не ссылка подключения'); }
  const id = (q.get('id') || '').toLowerCase(), r = q.get('r');
  if (!/^[0-9a-f]{64}$/.test(id) || !r) throw new Error('Это не ссылка подключения');
  let req; try { req = JSON.parse(r); } catch (e) { throw new Error('Ссылка повреждена'); }
  if (!req.manifestUrl) throw new Error('В ссылке нет данных сайта');
  let host = ''; try { host = new URL(req.manifestUrl).host; } catch (e) { throw new Error('Ссылка повреждена'); }
  return { clientId: id, req, host, bridge: bridgeFor(link), proof: (req.items || []).find(i => i.name === 'ton_proof') };
}
/* запрос подключения, пришедший прямо в адресе страницы (универсальная ссылка TON Connect) */
function tcFromUrl() {
  try {
    const q = new URLSearchParams(location.search);
    if (!/^[0-9a-f]{64}$/.test((q.get('id') || '').toLowerCase()) || !q.get('r')) return null;
    return tcParse(location.href);
  } catch (e) { return null; }
}
function tcEncrypt(obj, peerHex, secret) {
  const nonce = NACL.randomBytes(24);
  const box = NACL.box(te.encode(JSON.stringify(obj)), nonce, fromHex(peerHex), secret);
  const out = new Uint8Array(24 + box.length); out.set(nonce); out.set(box, 24);
  return b64(out);
}
function tcDecrypt(msg, peerHex, secret) {
  const all = unb64(msg);
  const m = NACL.box.open(all.slice(24), all.slice(0, 24), fromHex(peerHex), secret);
  if (!m) throw new Error('decrypt');
  return JSON.parse(td.decode(m));
}
async function tcPost(sess, obj) {
  const body = tcEncrypt(obj, sess.clientId, fromHex(sess.sec));
  const r = await fetch(`${sess.bridge}/message?client_id=${sess.pub}&to=${sess.clientId}&ttl=300`, { method: 'POST', body });
  if (!r.ok) throw new Error('Мост не принял сообщение (' + r.status + ')');
}
const concatU8 = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function sha256(u8) { return new Uint8Array(await crypto.subtle.digest('SHA-256', u8)); }
async function tonProof(host, payload, secretKey) {
  const ts = Math.floor(Date.now() / 1000), dom = te.encode(host);
  const wc = new Uint8Array(4); new DataView(wc.buffer).setInt32(0, S.addrObj.wc, false);
  const dl = new Uint8Array(4); new DataView(dl.buffer).setUint32(0, dom.length, true);
  const tsb = new Uint8Array(8); new DataView(tsb.buffer).setBigUint64(0, BigInt(ts), true);
  const msg = concatU8(te.encode('ton-proof-item-v2/'), wc, S.addrObj.hashPart, dl, dom, tsb, te.encode(payload || ''));
  const full = await sha256(concatU8(new Uint8Array([0xff, 0xff]), te.encode('ton-connect'), await sha256(msg)));
  return { timestamp: ts, domain: { lengthBytes: dom.length, value: host }, signature: b64(NACL.sign.detached(full, secretKey)), payload: payload || '' };
}
async function walletStateInitB64() {
  const cell = S.wallet.stateInit ? S.wallet.stateInit() : (await S.wallet.createStateInit()).stateInit;
  return b64(await cell.toBoc(false));
}
const TC_DEVICE = { platform: 'browser', appName: 'starlify', appVersion: '1.0.0', maxProtocolVersion: 2, features: ['SendTransaction', { name: 'SendTransaction', maxMessages: 4 }] };
async function tcConnect(parsed, secretKey) {
  const kp = NACL.box.keyPair();
  const sess = { clientId: parsed.clientId, pub: hexOf(kp.publicKey), sec: hexOf(kp.secretKey), bridge: parsed.bridge, host: parsed.host, at: Date.now() };
  const items = [{ name: 'ton_addr', address: S.addrObj.toString(false), network: S.net === 'testnet' ? '-3' : '-239', publicKey: hexOf(S.pub), walletStateInit: await walletStateInitB64() }];
  if (parsed.proof) items.push({ name: 'ton_proof', proof: await tonProof(parsed.host, parsed.proof.payload, secretKey) });
  await tcPost(sess, { event: 'connect', id: Date.now(), payload: { items, device: TC_DEVICE } });
  const list = tcSessions().filter(x => x.clientId !== sess.clientId); list.push(sess); tcSave(list);
  tcListen();
  return sess;
}
async function tcDisconnect(sess) {
  try { await tcPost(sess, { event: 'disconnect', id: Date.now(), payload: {} }); } catch (e) {}
  tcSave(tcSessions().filter(x => x.clientId !== sess.clientId)); tcListen();
}
let tcStreams = [];
function tcListen() {
  tcStreams.forEach(es => es.close()); tcStreams = [];
  if (!S.raw) return;
  const by = {};
  for (const x of tcSessions()) (by[x.bridge] = by[x.bridge] || []).push(x);
  for (const [bridge, list] of Object.entries(by)) {
    let last = ''; try { last = localStorage.getItem('vxw-tc-last-' + bridge) || ''; } catch (e) {}
    const es = new EventSource(`${bridge}/events?client_id=${list.map(x => x.pub).join(',')}${last ? '&last_event_id=' + encodeURIComponent(last) : ''}`);
    es.onmessage = e => {
      try { if (e.lastEventId) localStorage.setItem('vxw-tc-last-' + bridge, e.lastEventId); } catch (x) {}
      let data; try { data = JSON.parse(e.data); } catch (x) { return; }
      tcIncoming(data);
    };
    tcStreams.push(es);
  }
}
async function tcIncoming({ from, message }) {
  const sess = tcSessions().find(x => x.clientId === String(from || '').toLowerCase()); if (!sess) return;
  let req; try { req = tcDecrypt(message, sess.clientId, fromHex(sess.sec)); } catch (e) { return; }
  const reply = obj => tcPost(sess, { ...obj, id: String(req.id) }).catch(() => {});
  if (req.method === 'disconnect') { tcSave(tcSessions().filter(x => x.clientId !== sess.clientId)); tcListen(); reply({ result: {} }); toast(`${sess.host} отключён`); return; }
  if (req.method !== 'sendTransaction') { reply({ error: { code: 400, message: 'Method not supported' } }); return; }
  let tx; try { tx = JSON.parse(req.params[0]); } catch (e) { reply({ error: { code: 1, message: 'Bad request' } }); return; }
  const bad = m => { reply({ error: { code: 1, message: m } }); toast('Сайт прислал некорректный запрос'); };
  if (tx.network && String(tx.network) !== (S.net === 'testnet' ? '-3' : '-239')) return bad('Wrong network');
  if (tx.from) { try { if (new TW.utils.Address(tx.from).toString(false).toLowerCase() !== S.raw) return bad('Wrong wallet'); } catch (e) { return bad('Bad from'); } }
  if (!Array.isArray(tx.messages) || !tx.messages.length || tx.messages.length > 4) return bad('Bad messages');
  if (tx.valid_until && tx.valid_until * (tx.valid_until > 1e12 ? 0.001 : 1) < Date.now() / 1000) return bad('Request expired');
  S.tcReq = { sess, req, tx, reply };
  render('tcTx');
}
function tcMessages(tx) {
  return tx.messages.map(m => ({
    toAddress: m.address, amount: new TW.utils.BN(String(m.amount)), sendMode: 3,
    payload: m.payload ? TW.boc.Cell.oneFromBoc(TW.utils.base64ToBytes(m.payload)) : '',
    stateInit: m.stateInit ? TW.boc.Cell.oneFromBoc(TW.utils.base64ToBytes(m.stateInit)) : null
  }));
}
async function tcBuild(tx, secretKey, seqno) {
  const vu = tx.valid_until ? Math.floor(tx.valid_until > 1e12 ? tx.valid_until / 1000 : tx.valid_until) : undefined;
  return S.wallet.methods.transfers({ secretKey, seqno, messages: tcMessages(tx), validUntil: vu, expireAt: vu }).getQuery();
}
async function emulateBocFee(boc, needTon) {
  const balance = Math.round(Math.max(S.balance, needTon + 1) * 1e9);
  const r = await fetchRetry(api() + '/v2/wallet/emulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ boc, params: [{ address: S.raw, balance }] }) });
  if (!r.ok) throw new Error('emulate ' + r.status);
  const j = await r.json();
  return { fee: Math.max(0, -Number(j.event?.extra || 0)) / 1e9, actions: j.event?.actions || [] };
}
const siteIcon = host => `<img src="https://${esc(host)}/favicon.ico" alt="" class="site-ico">`;
document.addEventListener('error', e => { if (e.target?.classList?.contains('site-ico')) e.target.remove(); }, true);

V.tcList = () => {
  const list = tcSessions();
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Подключённые сайты</h2>
    ${list.length ? `<div class="list">${list.map((x, i) => `<div class="item"><div class="ico">${siteIcon(x.host)}</div>
      <div class="mid"><b>${esc(x.host)}</b><small>подключён ${new Date(x.at).toLocaleDateString(numLocale())}</small></div>
      <button class="pill" data-off="${i}">Отключить</button></div>`).join('')}</div>` : '<div class="empty">Пока ни одного сайта</div>'}
    <button class="btn primary" id="b-add">${ic('link', 18)}Подключить сайт</button>
    <p class="muted">На сайте нажми «Connect Wallet», выбери Tonkeeper и скопируй ссылку под QR-кодом. Потом вставь её здесь</p>
  </div>`;
  $('#b-back').onclick = () => render('settings');
  $('#b-add').onclick = () => render('tcLink');
  app.querySelectorAll('[data-off]').forEach(b => b.onclick = async () => { b.disabled = true; await tcDisconnect(list[+b.dataset.off]); toast('Сайт отключён'); render('tcList'); });
};
/* ---------- сканер QR: камера на весь экран, фонарик, картинка из галереи ---------- */
const canScan = () => true;
/* там, где браузер сам не читает QR (Safari на iPhone), по требованию грузим jsQR; подмену файла отсекает integrity */
let jsqrWait = null;
const loadJsQR = () => window.jsQR ? Promise.resolve() : jsqrWait || (jsqrWait = new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.integrity = 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx'; s.crossOrigin = 'anonymous';
  s.onload = ok; s.onerror = () => { jsqrWait = null; s.remove(); no(new Error('jsqr')); };
  document.head.appendChild(s);
}));
let scanStream = null, scanTimer = 0, scanBox = null;
function stopScan() {
  clearTimeout(scanTimer); scanTimer = 0;
  if (scanStream) { try { scanStream.getTracks().forEach(t => t.stop()); } catch (e) {} scanStream = null; }
}
function closeScanner() {
  stopScan();
  const box = scanBox; scanBox = null;
  if (!box) return false;
  box.classList.add('out'); setTimeout(() => box.remove(), 200);
  return true;
}
async function decodeQR(canvas) {
  if (window.NativeApp?.decodeQR) return NativeApp.decodeQR(canvas.toDataURL('image/jpeg', 0.85)) || '';
  if ('BarcodeDetector' in window) {
    const found = await new BarcodeDetector({ formats: ['qr_code'] }).detect(canvas);
    return found?.[0]?.rawValue || '';
  }
  await loadJsQR();
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  return window.jsQR(d.data, d.width, d.height)?.data || '';
}
/* onText возвращает true, если QR подошёл: тогда сканер закрывается */
function openScanner(onText) {
  closeScanner();
  const box = scanBox = document.createElement('div');
  box.className = 'scanner';
  box.innerHTML = `<video playsinline muted></video>
    <div class="sc-frame"><i></i><i></i><i></i><i></i><b></b></div>
    <button type="button" class="sc-close" aria-label="Закрыть">${ic('x', 22)}</button>
    <h2>Отсканируйте QR-код</h2>
    <p class="sc-msg" role="status"></p>
    <button type="button" class="sc-retry" hidden>Разрешить камеру</button>
    <button type="button" class="sc-torch" hidden aria-label="Фонарик"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M7 2h10v3l-2 4v13H9V9L7 5zm5 9a1.5 1.5 0 0 0-1.5 1.5v2a1.5 1.5 0 0 0 3 0v-2A1.5 1.5 0 0 0 12 11z"/></svg></button>
    <label class="sc-file">Выбрать из галереи<input type="file" accept="image/*" hidden></label>`;
  document.body.append(box);
  localizeIfNeeded(box);
  const q = c => box.querySelector(c), video = q('video'), msg = q('.sc-msg'), retry = q('.sc-retry'), torch = q('.sc-torch');
  const canvas = document.createElement('canvas'), cx = canvas.getContext('2d', { willReadFrequently: true });
  let last = '', done = false, on = false;
  const say = t => { msg.textContent = t; };
  const take = text => {
    if (done || !text) return false;
    if (text === last) return false;          // один и тот же код не разбираем дважды
    last = text;
    done = true;
    navigator.vibrate?.(30);
    closeScanner();
    if (onText(String(text).trim()) === false) toast('Этот QR-код не поддерживается');
    return true;
  };
  const draw = (src, sw, sh, crop) => {
    const side = crop ? Math.min(sw, sh) : 0, w = crop ? side : sw, h = crop ? side : sh;
    const k = Math.min(1, 900 / Math.max(w, h));
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    cx.drawImage(src, crop ? (sw - side) / 2 : 0, crop ? (sh - side) / 2 : 0, w, h, 0, 0, canvas.width, canvas.height);
  };
  const tick = async () => {
    if (scanBox !== box || !scanStream) return;
    if (video.videoWidth) { draw(video, video.videoWidth, video.videoHeight, true); try { if (take(await decodeQR(canvas))) return; } catch (e) {} }
    scanTimer = setTimeout(tick, 250);
  };
  const start = async () => {
    stopScan(); say(''); retry.hidden = true;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
    catch (e) { say('Нет доступа к камере. Разреши доступ или выбери картинку из галереи.'); retry.hidden = false; return; }
    if (scanBox !== box) { stream.getTracks().forEach(t => t.stop()); return; }
    scanStream = stream; video.srcObject = stream; try { await video.play(); } catch (e) {}
    const track = stream.getVideoTracks()[0];
    torch.hidden = !track.getCapabilities?.().torch;
    torch.onclick = async () => { on = !on; try { await track.applyConstraints({ advanced: [{ torch: on }] }); torch.classList.toggle('on', on); } catch (e) { toast('Фонарик не включился'); } };
    scanTimer = setTimeout(tick, 300);
  };
  q('.sc-close').onclick = closeScanner;
  retry.onclick = () => { window.NativeApp?.askCamera?.(); setTimeout(start, 400); };
  q('input').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const img = await createImageBitmap(f);
      draw(img, img.width, img.height, false);
      const text = await decodeQR(canvas);
      last = '';
      if (!take(text)) say('На картинке не нашлось QR-кода. Выбери другую.');
    } catch (err) { say('Не получилось открыть картинку.'); }
  };
  start();
}
const localizeIfNeeded = el => { if (lang() === 'en') { try { localizeEl(el); } catch (e) {} } };
function scanQR(done) { openScanner(done); }
/* адрес другой сети: спрашиваем сеть и монету из тех, что есть на балансе */
const foreignNets = a => /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a) ? ['trc'] : /^0x[0-9a-fA-F]{40}$/.test(a) ? ['eth', 'bsc']
  : /^(bc1[0-9a-z]{25,60}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a) ? ['btc'] : /^(ltc1[0-9a-z]{25,60}|[LM][1-9A-HJ-NP-Za-km-z]{26,33})$/.test(a) ? ['ltc']
  : /^D[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a) ? ['doge'] : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) ? ['sol'] : null;
V.scanpick = () => {
  const x = S.scanned; if (!x) return render('home');
  const list = sendOptions().filter(o => x.nets.includes(o.net));
  app.innerHTML = `<div class="view pickset">${tronHeader('Выберите сеть')}
    <p class="muted" style="overflow-wrap:anywhere">${esc(x.addr)}</p>
    ${list.length ? `<div class="coin-card">${list.map((o, i) => `<button type="button" class="coin-line pick" data-i="${i}"><span><b>${esc(o.sym)}</b> ${esc(CH_NET[o.net]?.name || o.net)}</span><b>${hid(fmtAmt(o.bal))}</b></button>`).join('')}</div>`
      : '<div class="empty">На этой сети нечего отправить: баланс пуст или адреса сетей ещё не созданы.</div>'}</div>`;
  $('#b-back').onclick = () => render('home');
  app.querySelectorAll('[data-i]').forEach(el => el.onclick = () => {
    list[+el.dataset.i].go();
    const to = $('#to'); if (to) { to.value = x.addr; to.dispatchEvent(new Event('input')); }
  });
};
function handleScan(text) {
  if (S.watch) { toast('Это кошелёк только для просмотра: ключей здесь нет'); return true; }
  const pid = payIdFrom(text);
  if (pid) { S.payId = pid; render('payInv'); return true; }
  let site = null; try { site = tcParse(text); } catch (e) {}
  if (site) { S.tcPending = site; render('tcConnect'); return true; }
  const link = text.replace(/^https:\/\/(?:app\.)?tonkeeper\.com\/transfer\//i, 'ton://transfer/');
  const p = parseToPayload(link);
  if (p && (TW.utils.Address.isValid(p.addr) || /\.(ton|t\.me)$/i.test(p.addr))) {
    let asset = 'TON';
    const jet = (link.match(/[?&]jetton=([^&]+)/i) || [])[1];
    if (jet) {
      let raw = ''; try { raw = new TW.utils.Address(decodeURIComponent(jet)).toString(false).toLowerCase(); } catch (e) {}
      if (!S.jettons.some(j => j.jetton.address === raw)) { toast('В QR просят токен, которого у тебя нет'); return true; }
      asset = raw;
    }
    // сумма в ссылке — в минимальных единицах: переводим только для TON, у токенов свои знаки
    S.draft = { asset, to: p.addr, amountInput: asset === 'TON' ? p.amount : '', comment: p.comment, fiat: false };
    render('send');
    const ta = $('#to'); if (ta) { ta.value = p.addr; ta.dispatchEvent(new Event('input')); }
    return true;
  }
  const addr = text.replace(/^(tron|ethereum|bitcoin|litecoin|dogecoin|solana):/i, '').split(/[?@]/)[0];
  const nets = foreignNets(addr);
  if (nets) { S.scanned = { addr, nets }; render('scanpick'); return true; }
  return false;
}
V.tcLink = () => {
  app.innerHTML = `<div class="view sheet">
    <div class="sheet-head"><button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button><h2>Подключить сайт</h2><span></span></div>
    <div class="box addr"><div class="box-main"><small>Ссылка подключения</small><textarea id="lnk" rows="3" autocomplete="off" spellcheck="false" placeholder="https://app.tonkeeper.com/ton-connect?v=2&id=…"></textarea></div>
      <button class="pill" id="b-paste" type="button">Вставить</button></div>
    <p class="muted">На сайте: «Connect Wallet» → Tonkeeper → под QR-кодом «Copy link». Или отсканируй QR-код камерой.</p>
    ${canScan() ? '<button class="btn" id="b-scan" type="button">Сканировать QR-код</button>' : ''}
    <div class="err" id="err"></div>
    <div class="sheet-foot"><button class="btn primary" id="b-next">Продолжить</button></div>
  </div>`;
  $('#b-back').onclick = () => render('tcList');
  const bScan = $('#b-scan'); if (bScan) bScan.onclick = () => openScanner(handleScan);
  $('#b-paste').onclick = async () => { try { $('#lnk').value = (await navigator.clipboard.readText()).trim(); } catch (e) { toast('Браузер не дал прочитать буфер. Вставь вручную'); } };
  $('#b-next').onclick = () => {
    try { S.tcPending = tcParse($('#lnk').value); render('tcConnect'); }
    catch (e) { $('#err').textContent = e.message; }
  };
};
/* разбор QR получателя: адрес TON, ссылка ton://transfer или имя .ton */
function parseToPayload(raw) {
  raw = (raw || '').trim();
  let addr = '', amount = '', comment = '';
  const m = raw.match(/^(?:ton|tonkeeper):\/\/transfer\/([^/?]+)(\?.*)?$/i);
  if (m) {
    addr = decodeURIComponent(m[1]);
    const q = new URLSearchParams((m[2] || '').replace(/^\?/, ''));
    const nano = q.get('amount'); if (nano && /^\d+$/.test(nano)) amount = String(Number(nano) / 1e9);
    comment = q.get('text') || q.get('comment') || '';
  } else if (TW.utils.Address.isValid(raw)) addr = raw;
  else if (/\.(ton|t\.me)$/i.test(raw)) addr = raw;
  else return null;
  return { addr, amount, comment };
}
/* разрешение имени .ton в адрес кошелька через TonAPI DNS */
async function resolveTon(name) {
  const r = await get(`/v2/dns/${encodeURIComponent(String(name).toLowerCase())}/resolve`);
  const a = r && r.wallet && r.wallet.address;
  return a ? friendly(a, true) : null;
}
V.tcConnect = () => {
  closeScanner();
  const p = S.tcPending; if (!p) return render('tcList');
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <div class="tx-head"><div class="ico big site">${siteIcon(p.host)}</div><h2>${esc(p.host)}</h2><p class="muted">хочет подключиться к кошельку</p></div>
    <div class="sum">
      <div><span>Кошелёк</span><span>${esc(walletName())} · ${esc(short(S.addr))}</span></div>
      <div><span>Сайт увидит</span><span>адрес и баланс</span></div>
      ${p.proof ? '<div><span>Подтверждение</span><span>подпись «я владелец адреса»</span></div>' : ''}
    </div>
    <div class="note">Сайт <b>не получит</b> секретную фразу и не сможет списать деньги без твоего подтверждения. Подключай только сайты, которым доверяешь</div>
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-ok">Подключить</button>
  </div>`;
  $('#b-back').onclick = () => render('tcLink');
  const done = async secretKey => {
    try { await tcConnect(p, secretKey); S.tcPending = null; render('tcDone', p.host); }
    catch (e) { render('tcConnect'); setTimeout(() => { const er = $('#err'); if (er) er.textContent = e.message || 'Не удалось подключиться'; }, 0); }
  };
  $('#b-ok').onclick = () => {
    if (!p.proof) { $('#b-ok').disabled = true; return done(null); }
    pinPad({
      title: 'Подтверди подключение', sub: p.host, throttle: true, back: () => render('tcConnect'),
      check: async pin => {
        let kp; try { const w = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(w); w.fill(''); } catch (e) { return false; }
        app.innerHTML = '<div class="view status"><div class="spin"></div><h2>Подключаю…</h2></div>';
        await done(kp.secretKey); kp.secretKey.fill(0); return true;
      }
    });
  };
};
V.tcDone = host => {
  app.innerHTML = `<div class="view status"><div class="big ok-state">${ic('check', 36)}</div><h2>Подключено</h2>
    <p class="muted">Вернись на ${esc(host)}. Запросы на оплату будут приходить сюда</p>
    <button class="btn primary" id="b-home">К кошельку</button></div>`;
  $('#b-home').onclick = () => render('home');
};
V.tcTx = () => {
  const q = S.tcReq; if (!q) return render('home');
  const { sess, tx } = q;
  const total = tx.messages.reduce((n, m) => n + Number(m.amount) / 1e9, 0);
  app.innerHTML = `<div class="view">
    <div class="tx-head"><div class="ico big site">${siteIcon(sess.host)}</div><h2>${esc(sess.host)}</h2><p class="muted">просит подтвердить транзакцию</p></div>
    <div class="sum">
      ${tx.messages.map(m => { let to = m.address; try { to = friendly(new TW.utils.Address(m.address).toString(false), true); } catch (e) {} return `<div><span>${m.payload ? 'Вызов контракта' : 'Перевод'}</span><span>${fmtAmt(Number(m.amount) / 1e9)} TON → ${esc(short(to))}</span></div>`; }).join('')}
      <div><span>Комиссия сети</span><span id="fee">считаю…</span></div>
      <div><span>Итого спишется</span><span id="total">${fmtAmt(total)} TON</span></div>
    </div>
    <div id="drain" hidden><div class="note scam-note"><b>Сайт списывает почти весь баланс TON.</b> Подтверждай, только если доверяешь ему.</div>
    <label class="drain-ok"><input type="checkbox" id="drain-ok"> <span>Да, понимаю</span></label></div>
    <div class="err" id="err"></div>
    <div class="row"><button class="btn" id="b-no">Отклонить</button><button class="btn primary" id="b-yes">Подтвердить</button></div>
  </div>`;
  let noFunds = false;
  const drain = total >= S.balance * 0.9;
  if (drain) {
    $('#drain').hidden = false; $('#b-yes').disabled = true;
    $('#drain-ok').onchange = () => { $('#b-yes').disabled = noFunds || !$('#drain-ok').checked; };
  }
  (async () => {
    try {
      const seqno = await getSeqno();
      const q0 = await tcBuild(tx, null, seqno);
      const { fee } = await emulateBocFee(TW.utils.bytesToBase64(await q0.toBoc(false)), total);
      if (S.view !== 'tcTx') return;
      $('#fee').textContent = `${fmt(fee, 6)} TON`; $('#total').textContent = `${fmtAmt(total + fee)} TON`;
      if (total + fee > S.balance) { $('#err').textContent = 'Недостаточно TON'; noFunds = true; $('#b-yes').disabled = true; }
    } catch (e) { if (S.view === 'tcTx') $('#fee').textContent = 'не удалось рассчитать'; }
  })();
  $('#b-no').onclick = () => { q.reply({ error: { code: 300, message: 'Reject Request' } }); S.tcReq = null; toast('Отклонено'); render('home'); };
  $('#b-yes').onclick = () => pinPad({
    title: 'Подтверди транзакцию', sub: `${fmtAmt(total)} TON · ${sess.host}`, throttle: true, back: () => render('tcTx'),
    check: async pin => {
      let kp; try { const w = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(w); w.fill(''); } catch (e) { return false; }
      app.innerHTML = '<div class="view status"><div class="spin"></div><h2>Отправляю…</h2></div>';
      try {
        const seqno = await getSeqno();
        const cell = await tcBuild(tx, kp.secretKey, seqno); kp.secretKey.fill(0);
        const boc = TW.utils.bytesToBase64(await cell.toBoc(false));
        const r = await fetchRetry(api() + '/v2/blockchain/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ boc }) });
        if (!r.ok) throw new Error('Сеть отклонила транзакцию (' + r.status + ')');
        q.reply({ result: boc }); S.tcReq = null;
        app.innerHTML = `<div class="view status"><div class="big ok-state">${ic('check', 36)}</div><h2>Отправлено</h2><p class="muted">Вернись на ${esc(sess.host)}</p><button class="btn primary" id="b-home">К кошельку</button></div>`;
        chime('ok');
        $('#b-home').onclick = () => { render('home'); refresh(); };
      } catch (e) {
        q.reply({ error: { code: 0, message: String(e.message || e) } }); S.tcReq = null;
        app.innerHTML = `<div class="view status"><div class="big fail">${ic('x', 36)}</div><h2>Не получилось</h2><p class="muted">${esc(e.message || e)}</p><button class="btn primary" id="b-home">К кошельку</button></div>`;
        $('#b-home').onclick = () => render('home');
      }
      return true;
    }
  });
};

/* ---------- счёт Starlify Pay: оплата с баланса этого кошелька ----------
   Из ссылки берётся только номер счёта, реквизиты кошелёк спрашивает у бота Starlify. */
const payIdFrom = t => (String(t).match(/(?:\/pay\/i\/|[?&]invoice=|start=inv_)([0-9a-f]{16})\b/) || [])[1] || '';
V.payInv = async () => {
  const id = S.payId; if (!id) return render('home');
  const leave = () => { S.payId = ''; render('home'); refresh(); };
  const done = (title, text, ok) => {
    app.innerHTML = `<div class="view status"><div class="big ${ok ? 'ok-state' : 'fail'}">${ic(ok ? 'check' : 'x', 36)}</div><h2>${title}</h2><p class="muted">${esc(text)}</p><button class="btn primary" id="b-home">К кошельку</button></div>`;
    $('#b-home').onclick = leave;
  };
  app.innerHTML = '<div class="view status"><div class="spin"></div><h2>Загружаю счёт…</h2></div>';
  let v;
  try {
    const r = await fetch(`${BOT_API}/pay/info/${id}`, { cache: 'no-store' });
    if (!r.ok) throw new Error();
    v = await r.json();
    await refresh();
  } catch (e) { if (S.view === 'payInv') done('Не получилось', 'Не удалось открыть счёт. Проверь интернет и попробуй ещё раз'); return; }
  if (S.view !== 'payInv' || S.payId !== id) return;
  if (!!v.testnet !== (S.net === 'testnet')) return done('Не получилось', v.testnet ? 'Это тестовый счёт. Переключи кошелёк в тестовую сеть в настройках и открой ссылку снова' : 'Счета оплачиваются только в основной сети');
  if (v.status === 'paid') return done('Счёт уже оплачен', '', true);
  if (v.status !== 'active' || v.expires * 1000 < Date.now()) return done('Срок счёта истёк', '');
  if (localStorage.getItem('vxw-paid-' + id)) return done('Платёж уже отправлен', 'Подтверждение сети занимает до минуты', true);
  const isTon = v.asset === 'TON', a = isTon ? null : assets().find(x => String(x.id).toLowerCase() === v.asset);
  const dec = isTon ? 9 : a ? a.decimals : v.decimals;
  const main = new TW.utils.BN(v.main), fee = new TW.utils.BN(v.fee), total = main.add(fee);
  const human = n => { const s = n.toString().padStart(dec + 1, '0'); return (dec ? s.slice(0, -dec) + '.' + s.slice(-dec) : s).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); };
  const sym = isTon ? 'TON' : (a ? a.symbol : v.currency);
  const amount = `${human(total)} ${sym}`;
  const count = fee.isZero() ? 1 : 2;
  const gas = isTon ? Number(total.toString()) / 1e9 + 0.01 : count * Number(JETTON_GAS) + 0.01;
  const lack = !isTon && (!a || new TW.utils.BN(a.units).lt(total)) ? `Не хватает ${sym}` : S.balance < gas ? (isTon ? 'Недостаточно TON' : 'Не хватает TON на комиссию сети') : '';
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <div class="tx-head"><h2>${esc(amount)}</h2><p class="muted">${esc(v.description || 'Счёт Starlify Pay')}${v.testnet ? ' · тестовая сеть' : ''}</p></div>
    <div class="sum">
      ${v.seller ? `<div><span>Продавец</span><span>${esc(v.seller)}</span></div>` : ''}
      <div><span>Кому</span><span>${esc(short(v.to))}</span></div>
      ${fee.isZero() ? '' : `<div><span>Комиссия сервиса (входит в сумму)</span><span>${esc(human(fee))} ${esc(sym)}</span></div>`}
      ${isTon ? '' : `<div><span>На комиссию сети</span><span>до ${fmtAmt(count * Number(JETTON_GAS))} TON</span></div>`}
    </div>
    <div class="err">${esc(lack)}</div>
    <button class="btn primary" id="b-yes"${lack ? ' disabled' : ''}>Оплатить</button>
  </div>`;
  $('#b-back').onclick = leave;
  $('#b-yes').onclick = () => pinPad({
    title: 'Подтверди оплату', sub: amount, throttle: true, back: () => render('payInv'),
    check: async pin => {
      let kp; try { const w = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(w); w.fill(''); } catch (e) { return false; }
      app.innerHTML = '<div class="view status"><div class="spin"></div><h2>Отправляю…</h2></div>';
      try {
        if (v.expires * 1000 < Date.now()) throw new Error('Срок счёта истёк');
        const parts = [[v.to, main, true]]; if (!fee.isZero()) parts.push([v.fee_to, fee, false]);
        const note = () => { const c = new TW.boc.Cell(); c.bits.writeUint(0, 32); c.bits.writeString(v.comment); return c; };
        const messages = parts.map(([to, n, isMain]) => {
          if (isTon) return { toAddress: to, amount: n, payload: isMain ? v.comment : '', sendMode: 3 };
          const body = new TW.boc.Cell();
          body.bits.writeUint(0x0f8a7ea5, 32); body.bits.writeUint(0, 64); body.bits.writeCoins(n);
          body.bits.writeAddress(new TW.utils.Address(to)); body.bits.writeAddress(S.addrObj);
          body.bits.writeBit(0); body.bits.writeCoins(new TW.utils.BN(1));
          if (isMain) { body.bits.writeBit(1); body.refs.push(note()); } else body.bits.writeBit(0);
          return { toAddress: new TW.utils.Address(a.wallet).toString(true, true, true), amount: TW.utils.toNano(JETTON_GAS), payload: body, sendMode: 3 };
        });
        const seqno = await getSeqno();
        const cell = await S.wallet.methods.transfers({ secretKey: kp.secretKey, seqno, messages }).getQuery(); kp.secretKey.fill(0);
        const boc = TW.utils.bytesToBase64(await cell.toBoc(false));
        const r = await fetchRetry(api() + '/v2/blockchain/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ boc }) });
        if (!r.ok) throw new Error('Сеть отклонила транзакцию (' + r.status + ')');
        localStorage.setItem('vxw-paid-' + id, '1');
        done('Оплата отправлена', 'Продавец получит подтверждение примерно через минуту', true);
      } catch (e) { done('Не получилось', e.message || String(e)); }
      return true;
    }
  });
};

/* ---------- Starlify Pay: проекты и балансы ----------
   Деньгами управляет бот Starlify. Кто ты, он узнаёт по подписи Telegram, поэтому раздел работает
   только в кошельке, открытом из бота. */
async function spayApi(action, body) {
  const r = await fetch(`${BOT_API}/pay/web/${action}`, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...body, init: TG_INIT, session: TG_INIT ? '' : spaySession() }) });
  const j = await r.json().catch(() => ({}));
  // сессия отозвана или истекла: предлагаем подключиться заново
  if (r.status === 401 && !TG_INIT && spaySession()) { setSpaySession(''); if (S.view === 'spay') render('spay'); }
  if (!r.ok) throw new Error(j.error || 'Нет связи с сервером');
  return j;
}
const spaySession = () => { try { return localStorage.getItem('vxw-spay-sess') || ''; } catch (e) { return ''; } };
const setSpaySession = t => { try { t ? localStorage.setItem('vxw-spay-sess', t) : (localStorage.removeItem('vxw-spay-sess'), localStorage.removeItem('vxw-tg-prof')); } catch (e) {} };
/* аккаунт Telegram, к которому подключено приложение (для настроек, без запроса к серверу) */
const tgProfile = () => { try { return JSON.parse(localStorage.getItem('vxw-tg-prof')) || null; } catch (e) { return null; } };
V.tg = () => {
  const back = () => render('settings');
  if (!TG_INIT && !spaySession()) return spayConnect(back, 'tg', 'Telegram', 'Подключи Telegram: аккаунт появится в настройках, важные действия будешь подтверждать в боте, заработает Starlify Pay.');
  const draw = p => {
    const name = p?.name || 'Telegram', user = p?.username ? '@' + p.username : '';
    spayShell('Telegram', `<div class="tg-acc"><span class="tg-ava">${esc((name[0] || '?').toUpperCase())}</span><b>${esc(name)}</b>${user ? `<small>${esc(user)}</small>` : ''}</div>
      <div class="list group">
        <div class="setting"><span>Статус</span><span class="setting-val">${TG_INIT ? 'Кошелёк открыт в Telegram' : 'Подключено'}</span></div>
        ${p ? `<div class="setting"><span>Кошельков в боте</span><span class="setting-val">${(p.addresses || []).length}</span></div>` : ''}
        <a class="setting" href="https://t.me/StarlifyWalletBot" target="_blank" rel="noopener"><span>Открыть бота</span>${ic('ext', 16)}</a>
      </div>
      <p class="muted">Через бота подтверждаются сжигание токенов и вывод из Starlify Pay. Секретная фраза и ключи остаются только на устройстве.</p>
      ${TG_INIT ? '' : '<button class="btn" id="tg-off">Отключить Telegram</button>'}`, back);
    const off = $('#tg-off'); if (off) off.onclick = () => { spayApi('logout', {}).catch(() => {}); setSpaySession(''); S.spay = null; render('settings'); };
  };
  draw(tgProfile());
  spayApi('profile', {}).then(p => {
    try { localStorage.setItem('vxw-tg-prof', JSON.stringify({ name: p.name, username: p.username, addresses: p.addresses })); } catch (e) {}
    if (S.view === 'tg') draw(p);
  }).catch(e => { const el = $('#sp-err'); if (el && S.view === 'tg') el.textContent = e.message; });
};
/* подключение приложения: код на экране, подтверждение кнопкой в боте */
function spayConnect(home, next = 'spay', title = 'Starlify Pay', text = 'Подключи приложение к боту, чтобы видеть свой профиль и проекты.') {
  spayShell(title, `<p class="muted">${text} Секретная фраза и ключи никуда не передаются.</p>
    <button class="btn primary" id="sp-link">Подключить</button><div id="sp-code"></div>`, home);
  $('#sp-link').onclick = async e => {
    const btn = e.currentTarget; btn.disabled = true;
    let x; try { x = await spayApi('link_start', {}); } catch (err) { btn.disabled = false; $('#sp-err').textContent = err.message; return; }
    const box = $('#sp-code'); if (!box) return;
    btn.hidden = true;
    box.innerHTML = `<p class="muted">Отправь этот код боту @StarlifyWalletBot или нажми «Открыть бота», затем «Это я»:</p><h2 style="letter-spacing:.3em;text-align:center">${esc(x.code)}</h2>
      <a class="btn primary" href="https://t.me/StarlifyWalletBot?start=link_${esc(x.link)}" target="_blank" rel="noopener" style="text-decoration:none">Открыть бота</a>`;
    let timer, busy = false;
    const back = () => { if (!document.hidden) wait(); };
    const stop = () => { clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
    document.addEventListener('visibilitychange', back); // вернулись из Telegram — проверяем без задержки
    const wait = async () => {
      if (!box.isConnected) return stop();
      if (busy) return;
      busy = true; clearTimeout(timer);
      try {
        const j = await spayApi('link_poll', { link: x.link, secret: x.secret });
        if (j.token) { stop(); setSpaySession(j.token); if (box.isConnected) render(next); return; }
      } catch (err) { if (/устарел/.test(err.message)) { stop(); if (box.isConnected) { box.innerHTML = ''; btn.hidden = false; btn.disabled = false; $('#sp-err').textContent = err.message; } return; } }
      busy = false; timer = setTimeout(wait, 3000);
    };
    timer = setTimeout(wait, 3000);
  };
}
const spayRole = { owner: 'владелец', admin: 'админ', viewer: 'наблюдатель' };
const spayRow = (k, v) => `<div><span>${k}</span><span>${v}</span></div>`;
const spayField = (id, hint, attrs = '') => `<div class="field"><input id="${id}" placeholder="${hint}" autocomplete="off" autocapitalize="off" spellcheck="false" ${attrs}></div>`;
function spayShell(title, body, back) {
  app.innerHTML = `<div class="view"><button class="back" id="b-back">${ic('back', 16)}Назад</button><h2>${esc(title)}</h2>${body}<div class="err" id="sp-err" role="alert"></div></div>`;
  $('#b-back').onclick = back;
}
/* выполняет действие, не даёт нажать дважды и показывает ошибку под формой */
async function spayRun(button, action, body, done) {
  if (button) button.disabled = true;
  const err = $('#sp-err'); if (err) err.textContent = '';
  try { const j = await spayApi(action, body); if (S.view === 'spay') done(j); }
  catch (e) { const at = $('#sp-err'); if (at) { at.textContent = e.message; at.scrollIntoView({ block: 'nearest' }); } if (button) button.disabled = false; }
}
V.spay = () => {
  const home = () => { S.spay = null; render('settings'); };
  // пауза, пока сервер бота выключен; с 1 января 2027 снимается сама
  if (Date.now() < Date.parse('2027-01-01T00:00:00+03:00')) return spayShell('Starlify Pay', '<p class="muted">Starlify Pay временно не работает до 1 января. Кошелёк работает как обычно.</p>', home);
  if (!TG_INIT && !spaySession()) return spayConnect(home);
  if (S.spay) return spayProject(S.spay);
  spayShell('Starlify Pay', '<div class="spin"></div>', home);
  spayRun(null, 'projects', {}, j => {
    spayShell('Starlify Pay', `<p class="muted">Выбери проект.</p>
      ${j.projects.length ? `<div class="list group">${j.projects.map(p => `<button class="setting" data-p="${p.id}"><i class="s-ico">${ic('layers', 22)}</i><span>${esc(p.name)} · ${spayRole[p.role]}</span></button>`).join('')}</div>` : '<p class="muted">Проектов пока нет.</p>'}
      ${spayField('sp-name', 'Название нового проекта', 'maxlength="40"')}<button class="btn primary" id="sp-new">Создать проект</button>
      ${TG_INIT ? '' : '<p class="muted" id="sp-who"></p><button class="btn" id="sp-off">Отключить приложение</button>'}`, home);
    if (!TG_INIT) {
      $('#sp-off').onclick = () => { spayApi('logout', {}).catch(() => {}); setSpaySession(''); S.spay = null; render('spay'); };
      spayApi('profile', {}).then(p => { try { localStorage.setItem('vxw-tg-prof', JSON.stringify({ name: p.name, username: p.username, addresses: p.addresses })); } catch (e) {} const el = $('#sp-who'); if (el) el.textContent = 'Профиль: ' + [p.name, p.username && '@' + p.username].filter(Boolean).join(' · '); }).catch(() => {});
    }
    app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { S.spay = b.dataset.p; render('spay'); });
    $('#sp-new').onclick = e => spayRun(e.target, 'create', { name: $('#sp-name').value }, p => { S.spay = p.id; render('spay'); });
  });
};
/* внутри проекта: своя главная и нижнее меню, как у кошелька */
const SPAY_DOCK = [['home', 'wallet', 'Главная'], ['jar', 'stake', 'Копилка'], ['bills', 'edit', 'Счета'], ['more', 'settings', 'Ещё']];
function spayProject(id) {
  const list = () => { S.spay = null; render('spay'); };
  const marks = { sent: 'обрабатывается', done: 'выполнен', failed: 'не прошёл', check: 'проверяется', paid: 'оплачен', active: 'ждёт оплаты', expired: 'просрочен' };
  let p, tab = 'home', inSub = false;
  spayShell('Проект', '<div class="spin"></div>', list);
  spayRun(null, 'project', { id }, j => open(j));
  const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = () => fn(el); };
  const val = sel => $(sel).value.trim();
  const open = (j, next) => { if (S.spay !== id) return; p = j; show(next || tab); };
  const reload = next => spayRun(null, 'project', { id }, j => open(j, next));
  /* экран внутри вкладки (пополнить, вывести, счёт): назад возвращает на вкладку */
  const sub = (title, body) => { inSub = true; spayShell(title, body, () => show(tab)); scrollTo(0, 0); };
  /* вывод подтверждают в чате с ботом, поэтому баланс на экране перепроверяем сами */
  const freeText = () => `Доступно ${p.available} GRAM. От ${p.min} GRAM, комиссия сервиса ${p.percent}% и сети ${p.gas} GRAM.`;
  const fresh = () => spayApi('project', { id }).then(n => {
    if (S.spay !== id || !p || JSON.stringify(n) === JSON.stringify(p)) return;
    p = n;
    const free = $('#sp-free'); if (free) free.textContent = freeText();
    const typing = [...app.querySelectorAll('input')].some(i => i.value || i === document.activeElement);
    if (!inSub && !typing && !$('#sp-keyout')?.textContent) show(tab);
  }).catch(() => {});
  clearInterval(S.spTimer);
  const timer = S.spTimer = setInterval(() => {
    if (S.view !== 'spay' || S.spay !== id) return clearInterval(timer);
    if (!document.hidden) fresh();
  }, 8000);
  const rows = (items, empty) => items.length ? `<div class="sum">${items.join('')}</div>` : `<p class="muted">${empty}</p>`;
  const payouts = () => rows(p.withdrawals.map(w => spayRow(`${esc(w.amount)} GRAM → ${esc(short(w.dest))}`, marks[w.status] || '')), 'Выводов пока нет.');

  function show(next) {
    tab = next; inSub = false;
    const owner = p.role === 'owner', manage = p.role !== 'viewer';
    const act = (aid, icon, name) => `<button class="act" id="${aid}"><b>${ic(icon, 24)}</b>${name}</button>`;
    const off = '<p class="muted">Балансы пока выключены.</p>';
    let body = '';
    if (tab === 'home') {
      const acts = (p.enabled ? act('sp-dep', 'down', 'Пополнить') + (manage ? act('sp-wd', 'up', 'Вывести') : '') : '') + (manage ? act('sp-new', 'plus', 'Счёт') : '') + act('sp-reload', 'refresh', 'Обновить');
      body = `<div class="view mono">
        <div class="m-top"><button class="wsw" id="sp-switch">${ic('layers', 24)}<span>${esc(p.name)}</span>${ic('chevDown', 16)}</button><span class="muted">${spayRole[p.role]}</span></div>
        <div class="hero"><div class="balance"><div class="hero-line"><span class="muted">Баланс проекта</span><em>${p.testnet ? 'тест' : 'GRAM'}</em></div>
          <div class="amt">${p.enabled ? esc(p.available) : '—'}</div><div class="fiat">${p.enabled ? `В копилке ${esc(p.jar)} GRAM${p.pending ? ' · вывод обрабатывается' : ''}` : 'Балансы пока выключены'}</div></div>
          <div class="actions">${acts}</div></div>
        ${p.enabled ? `<h3>Выводы</h3>${payouts()}` : ''}`;
    } else if (tab === 'jar') {
      body = `<div class="view"><h2>Копилка</h2>${!p.enabled ? off : `<div class="sum">${spayRow('Отложено', `<b>${esc(p.jar)} GRAM</b>`)}${spayRow('Доступно на балансе', esc(p.available) + ' GRAM')}</div>
        <p class="muted">Деньги в копилке нельзя вывести, пока их не достанут. Достаёт только владелец.</p>
        ${manage ? `${spayField('sp-jar', 'Сумма', 'inputmode="decimal"')}<button class="btn primary" id="sp-jin">Отложить</button>${owner ? '<button class="btn" id="sp-jout">Достать</button>' : ''}` : ''}`}`;
    } else if (tab === 'bills') {
      body = `<div class="view"><h2>Счета</h2>${manage ? '<button class="btn primary" id="sp-new">Выставить счёт</button>' : ''}
        ${rows(p.invoices.map(i => spayRow(`${esc(i.amount)} ${esc(i.currency)}${i.description ? ' · ' + esc(i.description) : ''}`, marks[i.status] || '')), 'Счетов пока нет.')}
        ${owner && p.enabled ? `<h3>Куда идут оплаты</h3><button class="btn" id="sp-mode">${p.mode === 'balance' ? 'На баланс проекта. Нажми, чтобы получать на кошелёк' : 'На твой кошелёк. Нажми, чтобы копить на балансе'}</button>` : ''}`;
    } else {
      body = `<div class="view"><h2>${esc(p.name)}</h2>${owner ? `<h3>Команда</h3>${p.team.map(m => `<button class="btn" data-del="${m.user}">Убрать ${esc(m.name)} (${spayRole[m.role]})</button>`).join('') || '<p class="muted">Пока только ты.</p>'}
        ${spayField('sp-user', '@username в Telegram')}<div class="row"><button class="btn" data-add="admin">Добавить админом</button><button class="btn" data-add="viewer">Наблюдателем</button></div>
        <h3>Название</h3>${spayField('sp-rename', 'Новое название', 'maxlength="40"')}<button class="btn" id="sp-ren">Переименовать</button>
        <h3>API</h3><button class="btn" id="sp-key">Создать новый API-ключ</button><div id="sp-keyout"></div>` : `<p class="muted">Твоя роль: ${spayRole[p.role]}</p><button class="btn danger" id="sp-leave">Выйти из проекта</button>`}
        <button class="btn" id="sp-other">Другой проект</button>`;
    }
    app.innerHTML = `${body}<div class="err" id="sp-err" role="alert"></div></div>`;
    spayDock(tab, k => { show(k); scrollTo(0, 0); });
    on('#sp-switch', list); on('#sp-other', list);
    on('#sp-reload', () => reload());
    on('#sp-dep', deposit); on('#sp-wd', withdraw); on('#sp-new', invoice);
    on('#sp-jin', b => spayRun(b, 'jar', { id, amount: val('#sp-jar'), into: true }, open));
    on('#sp-jout', b => spayRun(b, 'jar', { id, amount: val('#sp-jar'), into: false }, open));
    on('#sp-mode', b => spayRun(b, 'mode', { id, mode: p.mode === 'balance' ? 'wallet' : 'balance' }, open));
    on('#sp-ren', b => spayRun(b, 'rename', { id, name: val('#sp-rename') }, open));
    on('#sp-key', b => {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Старый ключ перестанет работать. Нажми ещё раз'; return; }
      spayRun(b, 'key', { id }, j => { $('#sp-keyout').innerHTML = `<p class="note">${esc(j.key)}</p><p class="muted">Сохрани сейчас: повторно не покажем.</p><button class="btn" id="sp-ck">Копировать ключ</button>`; on('#sp-ck', () => copy(j.key)); });
    });
    app.querySelectorAll('[data-add]').forEach(b => b.onclick = () => spayRun(b, 'add', { id, username: val('#sp-user'), role: b.dataset.add }, open));
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => spayRun(b, 'remove', { id, user: Number(b.dataset.del) }, open));
    on('#sp-leave', b => spayRun(b, 'leave', { id }, list));
    if (!TG_INIT) app.querySelectorAll('#sp-key, #sp-user, [data-add], [data-del]').forEach(el => { (el.closest('.field') || el).hidden = true; });
    if (!TG_INIT) $('#sp-ren')?.insertAdjacentHTML('afterend', '<p class="muted">API-ключ и команда настраиваются только в кошельке, открытом из бота в Telegram.</p>');
    if (!TG_INIT) app.querySelectorAll('.view.spay h3').forEach(h => { if (h.textContent === 'API') h.hidden = true; if (h.textContent === 'Команда') { h.hidden = true; if (h.nextElementSibling?.tagName === 'P') h.nextElementSibling.hidden = true; } });
  }

  function deposit() {
    sub('Пополнить', `<p class="muted">Отправь GRAM на этот адрес и обязательно укажи комментарий, иначе деньги не зачислятся сами.</p>
      ${p.testnet ? '<p class="note">Тестовая сеть: монеты ничего не стоят.</p>' : ''}
      <div class="sum">${spayRow('Адрес', esc(p.address))}${spayRow('Комментарий', esc(p.comment))}</div>
      <button class="btn primary" id="sp-ca">Копировать адрес</button><button class="btn" id="sp-cc">Копировать комментарий</button>`);
    on('#sp-ca', () => copy(p.address, 'Адрес скопирован'));
    on('#sp-cc', () => copy(p.comment, 'Комментарий скопирован'));
  }
  function withdraw() {
    sub('Вывести', `<p class="muted" id="sp-free">${esc(freeText())}</p>
      <div class="field sp-dest"><input id="sp-dest" placeholder="Адрес получателя" autocomplete="off" autocapitalize="off" spellcheck="false">${S.addr && !S.watch ? '<button type="button" id="sp-mine">Мой</button>' : ''}</div>${spayField('sp-sum', 'Сумма или «все»', 'inputmode="decimal"')}<button class="btn primary" id="sp-quote">Дальше</button>`);
    on('#sp-mine', () => { $('#sp-dest').value = S.addr; });
    fresh();
    on('#sp-quote', b => spayRun(b, 'quote', { id, dest: val('#sp-dest'), amount: val('#sp-sum') }, q => {
      spayShell('Проверь вывод', `<div class="sum">${spayRow('Адрес', esc(q.dest))}${spayRow('Сумма вывода', esc(q.amount) + ' GRAM')}${spayRow(`Комиссия сервиса ${p.percent}%`, esc(q.fee) + ' GRAM')}${spayRow('Комиссия сети', esc(q.gas) + ' GRAM')}${spayRow('Придёт', `<b>${esc(q.receive)} GRAM</b>`)}</div>
        <button class="btn primary" id="sp-ok">Подтвердить вывод</button>`, withdraw);
      on('#sp-ok', ok => spayRun(ok, 'withdraw', { id, dest: q.dest, amount: q.amount }, r => { toast(r.notice || 'Вывод отправлен'); open(r, 'home'); }));
    }));
  }
  function invoice() {
    sub('Новый счёт', `${spayField('sp-amt', 'Сумма в GRAM', 'inputmode="decimal"')}${spayField('sp-desc', 'За что (необязательно)', 'maxlength="200"')}<button class="btn primary" id="sp-inv">Создать ссылку на оплату</button><div id="sp-link"></div>`);
    on('#sp-inv', b => spayRun(b, 'invoice', { id, amount: val('#sp-amt'), currency: 'GRAM', description: val('#sp-desc') }, j => {
      b.disabled = false;
      $('#sp-link').innerHTML = `<p class="note">${esc(j.url)}</p><button class="btn" id="sp-cl">Копировать ссылку</button>`;
      on('#sp-cl', () => copy(j.url));
      spayApi('project', { id }).then(n => { p = n; }).catch(() => {});
    }));
  }
}
function spayDock(active, pick) {
  const view = app.querySelector('.view'); if (!view) return;
  const at = SPAY_DOCK.findIndex(d => d[0] === active);
  view.classList.add('has-dock', 'spay');
  view.insertAdjacentHTML('beforeend', `<nav class="dock"><div class="pill-nav" style="--at:${at}"><i class="glide"></i>${SPAY_DOCK.map(([k, i, n]) => `<button type="button" data-sp="${k}" class="${k === active ? 'on' : ''}">${ic(i, 22)}<span>${n}</span></button>`).join('')}</div></nav>`);
  view.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => pick(b.dataset.sp));
}

/* ---------- обмен через STON.fi (роутер v2) ---------- */
const TON_STON = 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c';
/* токены для обмена из проверенного списка STON.fi (не из сообщества, не в чёрном списке); берутся по убыванию популярности */
const SWAP_EXTRA = [
  { friendly: "EQA2kCVNwVsil2EM2mB0SkXytxCqQjS4mttjDpnXmwG9T6bO", name: "STON", symbol: "STON", decimals: 9, img: "https://asset.ston.fi/img/EQA2kCVNwVsil2EM2mB0SkXytxCqQjS4mttjDpnXmwG9T6bO/7c9798ce1e64707fb4cb8f025d4060f66b386ed381b50498e3b88731cedeffe8" },
  { friendly: "EQBaCgUwOoc6gHCNln_oJzb0mVs79YG7wYoavh-o1ItaneLA", name: "Utya", symbol: "UTYA", decimals: 9, img: "https://asset.ston.fi/img/EQBaCgUwOoc6gHCNln_oJzb0mVs79YG7wYoavh-o1ItaneLA/727e6cc971afdfa8ed9c698d0909eee9de344a0b6766ff5e4ddcc3323449d6f6" },
  { friendly: "EQBZ_cafPyDr5KUTs0aNxh0ZTDhkpEZONmLJA2SNGlLm4Cko", name: "Resistance Dog", symbol: "REDO", decimals: 9, img: "https://asset.ston.fi/img/EQBZ_cafPyDr5KUTs0aNxh0ZTDhkpEZONmLJA2SNGlLm4Cko/88d0249592ca2d167bbd0045754810f33b573193934114d7cc9fd33d150667f3" },
  { friendly: "EQBX6K9aXVl3nXINCyPPL86C4ONVmQ8vK360u6dykFKXpHCa", name: "GEMSTON", symbol: "GEMSTON", decimals: 9, img: "https://asset.ston.fi/img/EQBX6K9aXVl3nXINCyPPL86C4ONVmQ8vK360u6dykFKXpHCa/c6ab1e58e3b9b58a7429d38b7feab731afae2f66dc301a6c42041fdf7e9d7c9c" },
  { friendly: "EQBsosmcZrD6FHijA7qWGLw5wo_aH8UN435hi935jJ_STORM", name: "STORM", symbol: "STORM", decimals: 9, img: "https://asset.ston.fi/img/EQBsosmcZrD6FHijA7qWGLw5wo_aH8UN435hi935jJ_STORM/c862989a0b60faa178ae77a935d29a6deda782917360092351386fca33bfe0c8" },
  { friendly: "EQA1R_LuQCLHlMgOo1S4G7Y7W1cd0FrAkbA10Zq7rddKxi9k", name: "Tether Gold", symbol: "XAUt0", decimals: 6, img: "https://asset.ston.fi/img/EQA1R_LuQCLHlMgOo1S4G7Y7W1cd0FrAkbA10Zq7rddKxi9k/7788b6c3e7fa8ef4433b25442d9e7c8280adf41eb7942244dd98d9b21a165e86" },
  { friendly: "EQCuPm01HldiduQ55xaBF_1kaW_WAUy5DHey8suqzU_MAJOR", name: "Major", symbol: "MAJOR", decimals: 9, img: "https://asset.ston.fi/img/EQCuPm01HldiduQ55xaBF_1kaW_WAUy5DHey8suqzU_MAJOR/aea6edb39acc18a2958ed78165051844b8d4cec92b860866a25dd7f300a07e50" },
  { friendly: "EQACLXDwit01stiqK9FvYiJo15luVzfD5zU8uwDSq6JXxbP8", name: "Spintria", symbol: "SP", decimals: 8, img: "https://asset.ston.fi/img/EQACLXDwit01stiqK9FvYiJo15luVzfD5zU8uwDSq6JXxbP8/9243e012057599cf48f7ffec5636ed0d2513b4a0bd56a22ed69d2a5d309c2d31" },
  { friendly: "EQBKRSNRkeP1-2jcg5T_f__0s5Hj-vrbfNLMQy8dnZs7xd_p", name: "Hot Cherry", symbol: "CHERRY", decimals: 9, img: "https://asset.ston.fi/img/EQBKRSNRkeP1-2jcg5T_f__0s5Hj-vrbfNLMQy8dnZs7xd_p/01bca2cd788e49d3fc03b5e48551340907d0d582b9c73ffbead880b1404c12d8" },
  { friendly: "EQAQXlWJvGbbFfE8F3oS8s87lIgdovS455IsWFaRdmJetTon", name: "JetTon", symbol: "JETTON", decimals: 9, img: "https://asset.ston.fi/img/EQAQXlWJvGbbFfE8F3oS8s87lIgdovS455IsWFaRdmJetTon/8f3d0eaf65c9f877a21f0b102832b431c0df7a6b7788b8df9a57a4d0305320bf" },
  { friendly: "EQB420yQsZobGcy0VYDfSKHpG2QQlw-j1f_tPu1J488I__PX", name: "PX", symbol: "PX", decimals: 9, img: "https://asset.ston.fi/img/EQB420yQsZobGcy0VYDfSKHpG2QQlw-j1f_tPu1J488I__PX/67a56ff4fcba8f9b7d21d54840cf2c9fcfd1799a599eedbfff2653e63f08b423" },
  { friendly: "EQATcUc69sGSCCMSadsVUKdGwM1BMKS-HKCWGPk60xZGgwsK", name: "TON FISH MEMECOIN", symbol: "FISH", decimals: 9, img: "https://asset.ston.fi/img/EQATcUc69sGSCCMSadsVUKdGwM1BMKS-HKCWGPk60xZGgwsK/eb9b85acf06559b744c0a44fdcd6131ccd2651427822059eba2c3ac284b777eb" },
  { friendly: "EQD-cvR0Nz6XAyRBvbhz-abTrRC6sI5tvHvvpeQraV9UAAD7", name: "Catizen", symbol: "CATI", decimals: 9, img: "https://asset.ston.fi/img/EQD-cvR0Nz6XAyRBvbhz-abTrRC6sI5tvHvvpeQraV9UAAD7/7177e55473596c552cde4be5b94cc222ee229a49347f652303086b336cf188e8" }
];
function swapTokens() {
  const list = [{ id: 'TON', addr: TON_STON, symbol: 'TON', name: 'Toncoin', decimals: 9, balance: S.balance, logo: TON_LOGO }];
  const seen = new Set();
  for (const j of S.jettons) {
    const raw = String(j.jetton.address).toLowerCase(); seen.add(raw);
    if (isScamJetton(j)) continue;
    const pop = POPULAR.find(t => t.id === raw), img = safeImg(j.jetton.image);
    list.push({ id: raw, addr: pop?.friendly || friendly(raw, true), symbol: j.jetton.symbol, name: j.jetton.name, decimals: j.jetton.decimals ?? 9,
      balance: Number(j.balance) / 10 ** (j.jetton.decimals ?? 9), units: j.balance, wallet: j.wallet_address?.address,
      logo: pop?.logo ? pop.logo() : img ? `<img src="${img}" alt="">` : esc((j.jetton.symbol || '?')[0]) });
  }
  for (const t of POPULAR) if (!seen.has(t.id)) list.push({ id: t.id, addr: t.friendly, symbol: t.symbol, name: t.name, decimals: t.decimals, balance: 0,
    logo: t.logo ? t.logo() : S.popImg[t.id] ? `<img src="${safeImg(S.popImg[t.id])}" alt="">` : esc(t.symbol[0]) });
  for (const t of SWAP_EXTRA) {
    let raw; try { raw = new TW.utils.Address(t.friendly).toString(false).toLowerCase(); } catch (e) { continue; }
    if (seen.has(raw) || POPULAR.some(p => p.id === raw)) continue;
    list.push({ id: raw, addr: t.friendly, symbol: t.symbol, name: t.name, decimals: t.decimals, balance: 0,
      logo: safeImg(t.img) ? `<img src="${safeImg(t.img)}" alt="" loading="lazy">` : esc(t.symbol[0]) });
  }
  return list;
}
async function stonSimulate(from, to, units, slippage) {
  const q = new URLSearchParams({ offer_address: from.addr, ask_address: to.addr, units, slippage_tolerance: String(slippage), dex_version: '2' });
  const r = await fetch('https://api.ston.fi/v1/swap/simulate?' + q, { method: 'POST' });
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} throw new Error(m || 'HTTP ' + r.status); }
  const j = await r.json();
  if (j.router?.major_version !== 2) throw new Error('unsupported router');
  // STON.fi временно блокирует роутеры v2.1: обмен через заблокированный роутер возвращается назад с потерей на газ
  if (j.router?.is_locked) throw new Error('router locked');
  return j;
}
function swapBody(sim, deadline) {
  const C = TW.boc.Cell, A = x => new TW.utils.Address(x);
  const extra = new C();
  extra.bits.writeCoins(new TW.utils.BN(sim.min_ask_units));   // минимум с учётом проскальзывания
  extra.bits.writeAddress(S.addrObj);                          // кто получает
  extra.bits.writeCoins(new TW.utils.BN(0));                   // fwd_gas для custom_payload
  extra.bits.writeBit(0);                                      // без custom_payload
  extra.bits.writeCoins(new TW.utils.BN(0));                   // refund_fwd_gas
  extra.bits.writeBit(0);                                      // без refund_payload
  extra.bits.writeUint(10, 16);                                // ref_fee (без реферального адреса не взимается)
  extra.bits.writeAddress(null);                               // реферальный адрес: нет
  const b = new C();
  b.bits.writeUint(0x6664de2a, 32);                            // swap
  b.bits.writeAddress(A(sim.ask_jetton_wallet));               // кошелёк роутера для получаемой валюты
  b.bits.writeAddress(S.addrObj);                              // возврат при ошибке
  b.bits.writeAddress(S.addrObj);                              // сдача газа
  b.bits.writeUint(deadline, 64);
  b.refs.push(extra);
  return b;
}
async function buildSwap(d, secretKey, seqno) {
  const sim = d.sim, C = TW.boc.Cell, BN = TW.utils.BN;
  const body = swapBody(sim, d.deadline);
  if (d.from.id === 'TON') {
    // TON -> токен: TON уходят на pTON-кошелёк роутера
    const t = new C();
    t.bits.writeUint(0x01f3835d, 32);                          // ton_transfer
    t.bits.writeUint(0, 64);
    t.bits.writeCoins(new BN(sim.offer_units));
    t.bits.writeAddress(S.addrObj);                            // возврат при ошибке
    t.bits.writeBit(1); t.refs.push(body);
    const value = new BN(sim.offer_units).add(new BN(sim.gas_params.forward_gas));
    return S.wallet.methods.transfer({ secretKey, toAddress: new TW.utils.Address(sim.offer_jetton_wallet).toString(true, true, true, false), amount: value, seqno, payload: t, sendMode: 3 }).getQuery();
  }
  // токен -> что угодно: перевод своих токенов на адрес роутера с forward_payload = swap
  const jt = new C();
  jt.bits.writeUint(0x0f8a7ea5, 32);
  jt.bits.writeUint(0, 64);
  jt.bits.writeCoins(new BN(sim.offer_units));
  jt.bits.writeAddress(new TW.utils.Address(sim.router_address));
  jt.bits.writeAddress(S.addrObj);
  jt.bits.writeBit(0);
  jt.bits.writeCoins(new BN(sim.gas_params.forward_gas));
  jt.bits.writeBit(1); jt.refs.push(body);
  const myWallet = new TW.utils.Address(d.from.wallet).toString(true, true, true, false);
  return S.wallet.methods.transfer({ secretKey, toAddress: myWallet, amount: new BN(sim.gas_params.gas_budget), seqno, payload: jt, sendMode: 3 }).getQuery();
}
function unitsToNum(u, dec) { return Number(u) / 10 ** dec; }
// выбор монеты списком (обмен): items = [{ id, logo, name, sub, right }]
function coinPicker(items, onPick, current, title = 'Монета') {
  const el = document.createElement('div');
  el.className = 'picker full';
  el.innerHTML = `<div class="picker-card"><div class="sheet-head"><span></span><h2>${title}</h2><button type="button" class="round" data-x aria-label="Закрыть">${ic('x', 18)}</button></div>
    <input class="pick-q" placeholder="Поиск" autocomplete="off" aria-label="Поиск">
    <div class="pick-list">${items.map(x => `<button type="button" class="item tap" data-id="${esc(x.id)}" data-s="${esc((x.name + ' ' + x.sub).toLowerCase())}"><div class="ico">${x.logo}</div><div class="mid"><b>${esc(x.name)}</b><small>${esc(x.sub)}</small></div><div class="right">${esc(x.right)}${x.id === current ? ' ' + ic('check', 18) : ''}</div></button>`).join('')}</div></div>`;
  el.onclick = e => { const b = e.target.closest('[data-id]'); if (b || e.target === el || e.target.closest('[data-x]')) { el.remove(); if (b) onPick(b.dataset.id); } };
  el.querySelector('.pick-q').oninput = e => { const q = e.target.value.trim().toLowerCase(); el.querySelectorAll('[data-s]').forEach(b => b.hidden = !b.dataset.s.includes(q)); };
  app.appendChild(el);
}

V.swap = () => {
  const toks = swapTokens();
  // допуск изменения курса фиксированный 1%: если курс уйдёт сильнее, обмен отменится и деньги вернутся
  const st = S.swap || (S.swap = { from: 'TON', to: POPULAR[0].id, amount: '', slip: 0.01 });
  st.slip = 0.01;
  const from = toks.find(t => t.id === st.from) || toks[0];
  const to = toks.find(t => t.id === st.to && t.id !== from.id) || toks.find(t => t.id !== from.id);
  st.from = from.id; st.to = to.id;
  const stake = !!st.stake, unstake = stake && from.id !== 'TON';
  const title = !stake ? 'Обменять' : unstake ? 'Вывод из стейкинга' : 'Стейкинг';
  const token = (t, side) => `<button type="button" class="tok"${stake ? '' : ` data-open="${side}"`}><span class="ico sm">${t.logo}</span><b>${esc(t.symbol)}</b>${t.id === 'TON' ? '' : '<small class="net"></small>'}${stake ? '' : '<span class="ud"></span>'}</button>`;
  app.innerHTML = `<div class="view swap">
    <div class="sheet-head"><h2>${title}</h2><button class="round" id="b-back" aria-label="Закрыть">${ic('x', 18)}</button></div>
    ${stake ? `<p class="lead">${unstake ? 'tsTON меняется обратно на TON.' : '1 tsTON стоит дороже 1 TON, поэтому монет выходит меньше, а сумма в деньгах та же. Цена tsTON растёт за счёт наград.'}</p>` : ''}
    <div class="swap-box">
      <div class="swap-head"><span>Отправить</span><span>Баланс: ${fmt(from.balance, Math.min(from.decimals, 4))} <button type="button" id="b-max">МАКС</button></span></div>
      <div class="swap-row"><input id="amt" inputmode="decimal" placeholder="0" value="${esc(st.amount)}" aria-label="Сумма">${token(from, 'from')}</div>
    </div>
    <button class="flip" id="b-flip" aria-label="Поменять местами">${ic('updown', 20)}</button>
    <div class="swap-box">
      <div class="swap-head"><span>Получить</span></div>
      <div class="swap-row"><b class="got" id="got">0</b>${token(to, 'to')}</div>
    </div>
    <div class="quote" id="quote"></div>
    ${stake && !unstake ? '<div class="swap-box" id="earn" hidden></div>' : ''}
    <p class="rates" id="rates"></p>
    ${stake || !chnAddrs() ? '' : '<button type="button" class="xs-link" id="b-xs">Обмен в других сетях</button>'}
    <div class="err" id="err"></div>
    <p class="svc">Сервис предоставлен <b>STON.fi</b><br><a href="https://ston.fi/terms" target="_blank" rel="noopener">Условия</a> · <a href="https://ston.fi/privacy" target="_blank" rel="noopener">Политика</a></p>
    <button class="btn primary" id="b-go" disabled>Продолжить</button>
  </div>`;
  let timer, seq = 0;
  const quote = async () => {
    const v = $('#amt').value.trim().replace(',', '.'); st.amount = v;
    const re = new RegExp(`^\\d+(\\.\\d{1,${from.decimals}})?$`);
    $('#err').textContent = ''; $('#b-go').disabled = true; S.swapSim = null; $('#rates').hidden = false;
    if (!v || !re.test(v) || !(+v > 0)) { $('#quote').innerHTML = ''; $('#got').textContent = '0'; return; }
    $('#got').textContent = '…'; $('#quote').innerHTML = '';
    const my = ++seq;
    try {
      const sim = await stonSimulate(from, to, toUnits(v, from.decimals).toString(), st.slip);
      if (my !== seq || S.view !== 'swap') return;
      const got = unitsToNum(sim.ask_units, to.decimals), min = unitsToNum(sim.min_ask_units, to.decimals);
      const rate = got / +v, impact = Math.abs(Number(sim.price_impact) * 100);
      const reserve = from.id === 'TON' ? unitsToNum(sim.gas_params.forward_gas, 9) : unitsToNum(sim.gas_params.gas_budget, 9);
      const used = unitsToNum(sim.gas_params.estimated_gas_consumption, 9);
      const dexFee = unitsToNum(sim.fee_units, to.decimals);
      const needTon = (from.id === 'TON' ? +v : 0) + reserve + 0.01;
      if (st.max && from.id === 'TON') {
        const fit = Math.floor((S.balance - reserve - 0.01) * 1e4 - 1) / 1e4;
        if (fit > 0 && (+v > fit || fit - +v > 0.001)) { $('#amt').value = String(fit); return quote(); }
      }
      $('#got').textContent = fmt(got, Math.min(to.decimals, 4));
      $('#rates').hidden = true;
      $('#quote').innerHTML = `
        <div class="sum">
          ${st.stake && from.id === 'TON' ? '<div class="ton-back"><span>Это в TON, если вывести сейчас</span><span id="tonback">считаю…</span></div>' : ''}
          <div><span>Курс</span><span>1 ${esc(from.symbol)} = ${fmt(rate, rate < 1 ? 6 : 4)} ${esc(to.symbol)}</span></div>
          <div><span>Минимум к получению</span><span>${fmt(min, Math.min(to.decimals, 6))} ${esc(to.symbol)}</span></div>
          ${impact > 1 ? `<div><span>Влияние на цену</span><span class="minus-red">${fmt(impact, 2)}%</span></div>` : ''}
          <div><span>Комиссия обмена</span><span>${fmt(Number(sim.fee_percent) * 100, 2)}%</span></div>
          <div><span>Комиссия сети</span><span id="swgas">…</span></div>
        </div>`;
      if (st.stake && from.id === 'TON') stonSimulate(to, from, String(sim.ask_units), st.slip)
        .then(back => { if (my === seq && $('#tonback')) $('#tonback').textContent = `≈ ${fmt(unitsToNum(back.ask_units, 9), 4)} TON`; })
        .catch(() => { if (my === seq && $('#tonback')) $('#tonback').textContent = 'не удалось посчитать'; });
      // точная комиссия сети: эмуляция этого же обмена без подписи
      const dl = Math.floor(Date.now() / 1000) + 15 * 60;
      (from.id === 'TON' || from.wallet ? estimateFee({ kind: 'swap', sim, from, to, deadline: dl, attach: String((from.id === 'TON' ? +v : 0) + reserve) }) : Promise.reject())
        .then(f => { if (my === seq && $('#swgas')) $('#swgas').textContent = `${fmt(f, 6)} TON` + (S.rate.uah ? ` (≈ ${fmt(f * S.rate.uah, 2)} ${SIGN})` : ''); })
        .catch(() => { if (my === seq && $('#swgas')) $('#swgas').textContent = `≈ ${fmt(used, 3)} TON`; });
      if (+v > from.balance) { $('#err').textContent = `Недостаточно ${from.symbol}: доступно ${fmt(from.balance, 6)}`; return; }
      if (S.balance < needTon) { $('#err').textContent = `Нужно ${fmt(needTon, 3)} TON с учётом газа`; return; }
      if (impact > 15) { $('#err').textContent = 'Слишком сильное влияние на цену: уменьши сумму'; return; }
      S.swapSim = { sim, from, to, v, got, min, reserve, used };
      $('#b-go').disabled = false;
    } catch (e) {
      if (my !== seq) return;
      $('#got').textContent = '—'; $('#quote').innerHTML = '';
      $('#err').textContent = e && e.message === 'router locked' ? 'Для такой маленькой суммы STON.fi использует остановленный пул. Деньги не списаны. Попробуй сумму побольше: от 0,5 TON работает через рабочий пул' : 'Обмен этой пары сейчас недоступен';
    }
  };
  const earn = async () => {
    if (!stake || unstake) return;
    try {
      if (!S.apy) S.apy = (await get('/v2/staking/pool/EQCkWxfyhAkim3g2DjKQQg8T5P4g-Q1-K_jErGcDJZ4i-vqR')).pool.apy;
    } catch (e) { return; }
    const box = $('#earn'); if (!box || !S.apy) return;
    const typed = +$('#amt').value.replace(',', '.') || 0, n = typed || Math.floor(from.balance);
    const row = (name, days) => { const g = n * S.apy / 100 * days / 365; return `<div class="earn-row"><span>${name}</span><b>+${fmt(g, 4)} TON${S.rate.uah ? `<small>≈ ${fmt(g * S.rate.uah, 2)} ${SIGN}</small>` : ''}</b></div>`; };
    box.hidden = false;
    box.innerHTML = `<div class="swap-head"><span>Примерный доход с ${fmt(n, 4)} TON</span><span>${fmt(S.apy, 1)}% в год</span></div>${row('За неделю', 7)}${row('За месяц', 30)}${row('За год', 365)}<p class="muted">Ставка Tonstakers меняется, доход не гарантирован. Комиссии обмена не учтены.</p>`;
  };
  earn();
  $('#amt').addEventListener('input', earn);
  $('#amt').oninput = () => { st.max = false; clearTimeout(timer); timer = setTimeout(quote, 400); };
  $('#b-back').onclick = () => render('home');
  $('#b-max').onclick = () => {
    st.max = true;
    const max = from.id === 'TON' ? Math.max(0, from.balance - 0.6) : from.balance;
    $('#amt').value = from.id === 'TON' ? String(Math.floor(max * 1e4) / 1e4) : String(from.units ? Number(from.units) / 10 ** from.decimals : 0);
    quote();
  };
  app.querySelectorAll('[data-pct]').forEach(b => b.onclick = () => {
    st.max = false;
    const base = from.id === 'TON' ? Math.max(0, from.balance - 0.6) : from.balance;
    $('#amt').value = String(Math.floor(base * b.dataset.pct / 100 * 1e4) / 1e4);
    quote(); earn();
  });
  $('#b-flip').onclick = () => { [st.from, st.to] = [st.to, st.from]; st.amount = ''; render('swap'); };
  if ($('#b-xs')) $('#b-xs').onclick = () => { S.xs = null; render('xswap'); };
  app.querySelectorAll('[data-open]').forEach(btn => btn.onclick = () => {
    const side = btn.dataset.open;
    if (side === 'from' && !toks.some(t => t.balance > 0)) return toast('На кошельке пока нет монет');
    coinPicker(toks.filter(t => side === 'from' ? t.balance > 0 : t.id !== from.id).map(t => ({ id: t.id, logo: t.logo, name: t.symbol, sub: t.name || t.symbol, right: fmt(t.balance, 4) })), id => {
      if (side === 'from') { st.from = id; if (st.to === id) st.to = from.id; st.amount = ''; } else st.to = id;
      render('swap');
    }, side === 'from' ? from.id : to.id, side === 'from' ? 'Отправить' : 'Получить');
  });
  // догружаем значки монет, которых ещё нет в кэше
  const noImg = POPULAR.filter(t => !t.logo && !S.popImg[t.id] && toks.some(x => x.id === t.id && !x.logo.startsWith('<img')));
  if (noImg.length) Promise.all(noImg.map(async t => {
    try { const m = await get(`/v2/jettons/${t.friendly}`); const u = m.preview || m.metadata?.image; if (/^https:\/\//.test(u || '')) S.popImg[t.id] = u; } catch (e) {}
  })).then(() => {
    if (!noImg.some(t => S.popImg[t.id])) return;
    try { localStorage.setItem('vxw-popimg', JSON.stringify(S.popImg)); } catch (e) {}
    if (S.view === 'swap' && !st.amount && !document.querySelector('.picker.full')) render('swap');
  });
  // курс в обе стороны ещё до ввода суммы
  stonSimulate(from, to, toUnits('1', from.decimals).toString(), st.slip).then(sim => {
    const r = unitsToNum(sim.ask_units, to.decimals), el = $('#rates');
    if (!el || !(r > 0) || st.from !== from.id || st.to !== to.id) return;
    el.innerHTML = `1 ${esc(from.symbol)} ≈ ${fmt(r, r < 1 ? 3 : 2)} ${esc(to.symbol)}<br>1 ${esc(to.symbol)} ≈ ${fmt(1 / r, 1 / r < 1 ? 3 : 2)} ${esc(from.symbol)}`;
  }).catch(() => {});
  $('#b-go').onclick = () => { if (S.swapSim) render('swapconfirm'); };
  if (st.amount) quote();
  else $('#amt').focus(); // как в обычных кошельках: сразу клавиатура
};

V.swapconfirm = () => {
  const q = S.swapSim, st = S.swap; if (!q || !st) return render('swap');
  const verb = !st.stake ? 'Обменять' : q.from.id !== 'TON' ? 'Вывести' : 'Застейкать';
  const got = fmt(q.got, Math.min(q.to.decimals, 6)), row = (a, b) => `<div class="cf-row"><span>${a}</span><b>${esc(b)}</b></div>`;
  const side = (t, name, val) => `<div class="cf-row"><span class="cf-tok"><span class="ico sm">${t.logo}</span>${name}</span><b>${esc(val)} ${esc(t.symbol)}</b></div>`;
  app.innerHTML = `<div class="view sheet">
    <div class="sheet-head"><button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button><h2>${!st.stake ? 'Подтверди обмен' : verb}</h2><span></span></div>
    <div class="cf-card cf-pair">${side(q.from, 'Отдаёшь', q.v)}${side(q.to, 'Получаешь', '≈ ' + got)}</div>
    <div class="cf-card">${row('Курс', `1 ${q.from.symbol} = ${fmt(q.got / +q.v, q.got / +q.v < 1 ? 6 : 4)} ${q.to.symbol}`)}
      ${row('Минимум к получению', `${fmt(q.min, Math.min(q.to.decimals, 6))} ${q.to.symbol}`)}
      ${row('Комиссия обмена', `${fmt(Number(q.sim.fee_percent) * 100, 2)}%`)}
      ${row('Комиссия сети', `≈ ${fmt(q.used, 3)} TON`)}</div>
    <p class="muted">Обмен необратим. Если курс уйдёт больше чем на 1%, деньги вернутся.</p>
    <button class="btn primary" id="b-yes">${verb}</button></div>`;
  $('#b-back').onclick = () => render('swap');
  $('#b-yes').onclick = () => {
    const deadline = Math.floor(Date.now() / 1000) + 15 * 60;
    S.draft = { kind: 'swap', sim: q.sim, from: q.from, to: q.to, deadline, attach: String((q.from.id === 'TON' ? +q.v : 0) + q.reserve),
      doneText: `${q.v} ${q.from.symbol} → ≈ ${fmt(q.got, 6)} ${q.to.symbol}. Токены придут через несколько секунд` };
    pinPad({
      title: 'Подтверди ПИН-кодом', sub: `${q.v} ${q.from.symbol} → ≈ ${fmt(q.got, 6)} ${q.to.symbol}`, throttle: true,
      back: () => render('swapconfirm'),
      check: async pin => {
        let kp;
        try { const w = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(w); w.fill(''); } catch (e) { return false; }
        sendNow(kp.secretKey); return true;
      }
    });
  };
};

/* скам: tonapi помечает такие события, отправителей, токены и NFT */
/* Общий кошелёк Starlify Pay: TonAPI считает новый безымянный адрес подозрительным и помечает его выплаты скамом. */
const SPAY_POOL = '0:b01a412bab61310251e35a77823471793bf84bb5cef5ce7e32b306084daacf57';
const fromSpay = e => (e.actions || []).length > 0 && e.actions.every(a => a.TonTransfer?.sender?.address === SPAY_POOL);
const isScamEvent = e => !fromSpay(e) && !!(e.is_scam || (e.actions || []).some(a => (a.TonTransfer || a.JettonTransfer || a.NftItemTransfer || {}).sender?.is_scam || (a.JettonTransfer?.jetton && isScamJetton(a.JettonTransfer))));
const SCAM_RX = /(https?:|www\.|t\.me\/|\.(com|io|net|org|xyz|app|site|top|click|live|pro|cc|me|co|ru)|claim|reward|airdrop|bonus|visit|voucher|gift|locked|free)/i;
const isScamJetton = j => j.jetton?.verification === 'blacklist' || (j.jetton?.verification !== 'whitelist' && SCAM_RX.test(((j.jetton?.name || '') + ' ' + (j.jetton?.symbol || '')).replace(/\s*\.\s*/g, '.')));
const isScamNft = n => n.trust === 'blacklist';
const SCAM_TAG = '<span class="tag-scam">Скам</span>';
async function loadMoreEvents() {
  if (!S.events.length || S.evLoading) return;
  S.evLoading = true;
  try {
    const last = S.events[S.events.length - 1];
    const r = await get(`/v2/accounts/${encodeURIComponent(S.raw)}/events?limit=40&before_lt=${last.lt}`);
    const more = (r.events || []).filter(e => !S.events.some(x => x.event_id === e.event_id));
    S.events = S.events.concat(more);
    S.evMore = (r.events || []).length >= 40;
  } catch (e) { toast('Не удалось загрузить, попробуй ещё раз'); }
  S.evLoading = false;
  lastSig = ''; if (S.view === 'home') renderHome(); else if (S.view === 'asset') render('asset', S.assetId);
}
/* одно действие операции: что показать в строке истории */
function actInfo(a) {
  const mine = x => (x?.address || '').toLowerCase() === S.raw;
  const who = x => { if (!x) return ''; if (x.name) return x.name; try { return short(new TW.utils.Address(x.address).toString(true, true, true, S.net === 'testnet')); } catch (e) { return short(x.address || ''); } };
  const sum = (v, dec, sym, plus) => ({ cls: plus ? 'plus' : 'minus', text: `${plus ? '+' : '−'}${fmtAmt(Number(v) / 10 ** dec, dec)} ${sym}` });
  const b = a.JettonBurn;
  if (b) return { dir: 'out', icon: 'up', title: 'Сожжено', sub: b.jetton?.name || '', sums: [sum(b.amount, b.jetton?.decimals ?? 9, b.jetton?.symbol || '', false)] };
  const t = a.TonTransfer || a.JettonTransfer;
  if (t) {
    const inc = mine(t.recipient);
    return { dir: inc ? 'in' : 'out', icon: inc ? 'down' : 'up', title: inc ? 'Получено' : 'Отправлено', sub: who(inc ? t.sender : t.recipient), comment: t.comment,
      sums: [sum(t.amount, a.TonTransfer ? 9 : (t.jetton?.decimals ?? 9), a.TonTransfer ? 'TON' : (t.jetton?.symbol || ''), inc)] };
  }
  const w = a.JettonSwap;
  if (w) {
    const side = (ton, amount, jet, plus) => Number(ton) ? sum(ton, 9, 'TON', plus) : sum(amount || 0, jet?.decimals ?? 9, jet?.symbol || '', plus);
    return { dir: '', icon: 'updown', title: 'Обмен', sub: w.router?.name || w.dex || '',
      sums: [side(w.ton_out, w.amount_out, w.jetton_master_out, true), side(w.ton_in, w.amount_in, w.jetton_master_in, false)] };
  }
  const c = a.SmartContractExec;
  if (c) return { dir: 'out', icon: 'activity', title: 'Вызов контракта', sub: who(c.contract), sums: Number(c.ton_attached) ? [sum(c.ton_attached, 9, 'TON', false)] : [] };
  const n = a.NftItemTransfer;
  if (n) { const inc = mine(n.recipient); return { dir: inc ? 'in' : 'out', icon: inc ? 'down' : 'up', title: inc ? 'Получено NFT' : 'Отправлено NFT', sub: who(inc ? n.sender : n.recipient), comment: n.comment, sums: [] }; }
  if (a.type === 'ContractDeploy') return { dir: '', icon: 'activity', title: 'Кошелёк активирован', sub: '', sums: [] };
  return { dir: '', icon: 'activity', title: a.simple_preview?.name || a.type || 'Операция', sub: a.simple_preview?.description || '', sums: a.simple_preview?.value ? [{ cls: '', text: a.simple_preview.value }] : [] };
}
const shownActs = e => { const l = (e.actions || []).filter(a => a.type !== 'ContractDeploy'); return l.length ? l : e.actions || []; };
function actRow(e, a, when, scam) {
  const x = actInfo(a);
  const state = (e.in_progress ? ' · в обработке' : '') + (a.status !== 'ok' ? ' · ошибка' : '');
  /* длинный тикер (часто у скама) обрезаем, чтобы он не сжимал описание операции */
  const cut = t => t.replace(/^([−+]?[\d\s.,]+ )(.{8,})$/, (m, n, sym) => n + sym.slice(0, 6) + '…');
  const sums = x.sums.map(s => `<span class="${s.cls}">${S.hide ? '••••' : esc(cut(s.text))}</span>`).join('');
  return `<div class="ev-act"><div class="ico ${x.dir}">${ic(x.icon)}</div>
    <div class="mid"><b>${esc(x.title)}${state ? `<i>${state}</i>` : ''}${scam ? SCAM_TAG : ''}</b><small>${esc(x.sub)}</small>${x.comment && !scam ? `<em class="bubble">${esc(x.comment)}</em>` : ''}</div>
    <div class="right">${sums}<small>${esc(when)}</small></div></div>`;
}
function historyHtml(only, emptyText) {
  if (!S.loaded) return '<div class="empty">Загружаю…</div>';
  const all = S.events.map((e, idx) => [e, idx]).filter(([e]) => !only || only(e));
  const scamCount = all.filter(([e]) => isScamEvent(e)).length;
  const hasDir = (e, d) => (e.actions || []).some(a => actInfo(a).dir === d);
  const f = S.evFilter || '';
  const list = (S.hideScam ? all.filter(([e]) => !isScamEvent(e)) : all).filter(([e]) => !f || hasDir(e, f));
  const chips = all.length ? `<div class="ev-filter">${[['', 'Все'], ['in', 'Получено'], ['out', 'Отправлено']].map(([k, n]) => `<button type="button" class="chip-btn${f === k ? ' on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>` : '';
  const head = `<div class="list-head"><span>Операции</span><span class="head-tools">${scamCount || S.hideScam ? `<button id="b-scam">${S.hideScam ? `Показать скам${scamCount ? ' · ' + scamCount : ''}` : 'Скрыть скам'}</button>` : ''}</span></div>`;
  const more = S.evMore ? `<button class="btn more" id="b-more">${S.evLoading ? 'Загружаю…' : 'Показать ещё'}</button>` : '';
  if (!list.length) return head + chips + `<div class="empty">${f ? 'Таких операций нет' : emptyText || 'Пока нет операций. Нажми «Получить», чтобы пополнить кошелёк'}</div>` + more;
  let lastDay = '';
  const search = `<input class="ev-search" id="ev-q" placeholder="Поиск: имя, адрес, сумма, комментарий" value="${esc(S.evQuery || '')}" autocomplete="off">`;
  return head + search + chips + list.map(([e, idx]) => {
    if (!e.actions?.length) return '';
    const date = new Date(e.timestamp * 1000);
    const when = date.toLocaleTimeString(numLocale(), { hour: '2-digit', minute: '2-digit' });
    const day = dayLabel(date), dayHead = day !== lastDay ? `<h3 class="day">${day}</h3>` : '';
    lastDay = day;
    const scam = isScamEvent(e);
    return dayHead + `<div class="item ev${scam ? ' scam' : ''}" data-i="${idx}">${shownActs(e).map(a => actRow(e, a, when, scam)).join('')}</div>`;
  }).join('') + more;
}

function dayLabel(d) {
  const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return lang() === 'en' ? 'Today' : 'Сегодня';
  if (d.toDateString() === y.toDateString()) return lang() === 'en' ? 'Yesterday' : 'Вчера';
  return d.toLocaleDateString(numLocale(), { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
function friendly(raw, bounce) {
  try { return new TW.utils.Address(raw).toString(true, true, bounce, S.net === 'testnet'); } catch (e) { return raw; }
}
/* выгрузка истории операций в CSV (файл на устройстве пользователя) */
function csvCell(s) { s = String(s == null ? '' : s); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function exportHistoryCsv() {
  const en = lang() === 'en';
  const rows = [en ? ['Date', 'Type', 'Amount', 'Token', 'Counterparty', 'Comment', 'Transaction']
                   : ['Дата', 'Тип', 'Сумма', 'Токен', 'Контрагент', 'Комментарий', 'Транзакция']];
  for (const e of S.events) {
    if (S.hideScam && isScamEvent(e)) continue;
    const a = e.actions && e.actions[0]; const t = a && (a.TonTransfer || a.JettonTransfer); if (!t) continue;
    const incoming = ((t.recipient && t.recipient.address) || '').toLowerCase() === S.raw;
    const other = incoming ? t.sender : t.recipient;
    let otherAddr = (other && other.name) || '';
    if (!otherAddr && other && other.address) { try { otherAddr = new TW.utils.Address(other.address).toString(true, true, true, S.net === 'testnet'); } catch (x) { otherAddr = other.address; } }
    const dec = a.TonTransfer ? 9 : (t.jetton && t.jetton.decimals != null ? t.jetton.decimals : 9);
    const val = Number(t.amount) / 10 ** dec;
    const sym = a.TonTransfer ? 'TON' : ((t.jetton && t.jetton.symbol) || '');
    const when = new Date(e.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 16);
    const type = en ? (incoming ? 'Received' : 'Sent') : (incoming ? 'Получено' : 'Отправлено');
    rows.push([when, type, (incoming ? '+' : '-') + fmt(val, 9), sym, otherAddr, t.comment || '', e.event_id || '']);
  }
  const csv = '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'starlify-history.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

V.tx = e => {
  if (!e) return render('home');
  const acts = shownActs(e), a = acts[0] || {}, t = a.TonTransfer || a.JettonTransfer;
  const incoming = t && (t.recipient?.address || '').toLowerCase() === S.raw;
  const host = S.net === 'testnet' ? 'https://testnet.tonviewer.com/' : 'https://tonviewer.com/';
  const when = new Date(e.timestamp * 1000).toLocaleString(numLocale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fee = !incoming && Number(e.extra) < 0 ? -Number(e.extra) / 1e9 : 0;
  let amountLine = '', otherLbl = '', other = null;
  if (t) {
    const dec = a.TonTransfer ? 9 : (t.jetton?.decimals ?? 9), sym = a.TonTransfer ? 'TON' : (t.jetton?.symbol || '');
    amountLine = `${incoming ? '+' : '−'}${fmt(Number(t.amount) / 10 ** dec, dec)} ${sym}`;
    other = incoming ? t.sender : t.recipient; otherLbl = incoming ? 'Отправитель' : 'Получатель';
  }
  const otherAddr = other?.address ? friendly(other.address, !other.is_wallet) : '';
  const status = e.in_progress ? 'в обработке' : a.status === 'ok' ? 'выполнено' : 'ошибка';
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <div class="tx-head">
      <div class="ico big ${t ? (incoming ? 'in' : 'out') : ''}">${t ? ic(incoming ? 'down' : 'up', 24) : ic('activity', 24)}</div>
      <h2>${t ? (incoming ? 'Получено' : 'Отправлено') : esc(actInfo(a).title)}</h2>
      ${amountLine ? `<div class="tx-amt ${incoming ? 'plus' : 'minus'}">${esc(amountLine)}</div>` : `<p class="muted">${esc(a.simple_preview?.description || '')}</p>`}
    </div>
    ${isScamEvent(e) ? '<div class="note scam-note"><b>Это скам.</b> Не переходи по ссылкам из комментария и не отправляй ничего в ответ</div>' : ''}
    ${acts.length > 1 || (!t && acts.length) ? `<div class="tx-acts"><div class="item ev">${acts.map(x => actRow(e, x, '', isScamEvent(e))).join('')}</div></div>` : ''}
    <div class="sum">
      <div><span>Статус</span><span>${status}</span></div>
      <div><span>Дата</span><span>${esc(when)}</span></div>
      ${otherAddr ? `<div><span>${otherLbl}</span><span class="copyable" data-copy="${esc(otherAddr)}">${other?.name ? esc(other.name) + '<br>' : ''}${esc(otherAddr)}${ic('copy', 14)}</span></div>` : ''}
      ${t?.comment ? `<div><span>Комментарий</span><span class="user-text">${esc(t.comment)}</span></div>` : ''}
      ${fee ? `<div><span>Комиссия</span><span>${fmt(fee, 6)} TON</span></div>` : ''}
    </div>
    <div class="row">
      ${otherAddr && incoming === false ? `<button class="btn" id="b-again">Отправить ещё</button>` : ''}
      <a class="btn" href="${host}transaction/${esc(e.event_id)}" target="_blank" rel="noopener noreferrer">В обозревателе ↗</a>
    </div>
  </div>`;
  $('#b-back').onclick = () => render('home');
  app.querySelectorAll('[data-copy]').forEach(el => el.onclick = () => copy(el.dataset.copy, 'Адрес скопирован'));
  const again = $('#b-again');
  if (again) again.onclick = () => { S.draft = { asset: a.JettonTransfer ? t.jetton?.address : 'TON', to: otherAddr }; render('send'); };
};

/* все, кому уже отправляли, и адресная книга */
function knownRecipients() {
  const out = [];
  for (const e of S.events) {
    const a = e.actions?.[0], t = a && (a.TonTransfer || a.JettonTransfer);
    if (t?.recipient?.address && !isScamEvent(e) && (t.sender?.address || '').toLowerCase() === S.raw) out.push(t.recipient.address.toLowerCase());
  }
  for (const c of contacts()) { try { out.push(new TW.utils.Address(c.addr).toString(false).toLowerCase()); } catch (e) {} }
  return out;
}
/* подмена адреса: совпадают края, а середина другая */
function similarTo(A) {
  const known = knownRecipients(), raw = A.toString(false).toLowerCase();
  if (known.includes(raw)) return '';
  const f = friendly(raw, false);
  for (const k of known) {
    const g = friendly(k, false);
    if (f.slice(-5) === g.slice(-5) || (f.slice(-3) === g.slice(-3) && f.slice(2, 5) === g.slice(2, 5))) return g;
  }
  return '';
}

/* недавние получатели — из истории исходящих */
function recents() {
  const seen = new Set(), out = [];
  for (const e of S.events) {
    const a = e.actions?.[0], t = a && (a.TonTransfer || a.JettonTransfer);
    if (!t || (t.recipient?.address || '').toLowerCase() === S.raw || !t.recipient?.address) continue;
    const addr = friendly(t.recipient.address, !t.recipient.is_wallet);
    if (seen.has(addr)) continue; seen.add(addr);
    out.push({ addr, name: t.recipient.name || short(addr) });
    if (out.length >= 4) break;
  }
  return out;
}
/* ---------- адресная книга (имена получателей, только на этом устройстве) ---------- */
function contacts() { try { return JSON.parse(localStorage.getItem('vxw-contacts')) || []; } catch (e) { return []; } }
function contactName(addr) { return (contacts().find(c => c.addr === addr) || {}).name; }
const rawAddr = a => { try { return new TW.utils.Address(a).toString(false).toLowerCase(); } catch (e) { return a; } };
function findContact(addr) { const r = rawAddr(addr); return contacts().find(c => rawAddr(c.addr) === r); }
function saveContact(addr, name, fav) {
  const old = findContact(addr), l = contacts().filter(c => rawAddr(c.addr) !== rawAddr(addr));
  l.unshift({ addr, name: String(name).slice(0, 24), fav: fav ?? !!old?.fav });
  l.sort((a, b) => !!b.fav - !!a.fav);
  try { localStorage.setItem('vxw-contacts', JSON.stringify(l.slice(0, 30))); } catch (e) {}
}
/* выбор получателя: сначала сохранённые контакты, затем недавние */
function sendPickList() {
  const out = [], seen = new Set();
  for (const c of contacts().sort((a, b) => !!b.fav - !!a.fav)) { if (seen.has(c.addr)) continue; seen.add(c.addr); out.push(c); if (out.length >= 6) return out; }
  for (const r of recents()) { if (seen.has(r.addr)) continue; seen.add(r.addr); out.push({ addr: r.addr, name: contactName(r.addr) || r.name }); if (out.length >= 6) break; }
  return out;
}
/* ---------- авто-блокировка (минуты; 0 = никогда) ---------- */
const LOCK_OPTS = [1, 5, 15, 30, 0];
function lockMin() { try { const m = localStorage.getItem('vxw-lock'); return m == null ? 15 : +m; } catch (e) { return 15; } }
function lockMs() { const m = lockMin(); return m > 0 ? m * 60000 : 0; }
function lockLabel() { const m = lockMin(); return m > 0 ? m + ' мин' : 'Никогда'; }

/* ---------- экран актива ---------- */
/* ---------- график цены как в CryptoBot ---------- */
const CG_ID = { TON: 'the-open-network', BTC: 'bitcoin', LTC: 'litecoin', DOGE: 'dogecoin', ETH: 'ethereum', BNB: 'binancecoin', SOL: 'solana', USDT: 'tether', TRX: 'tron' };
const CHART_CACHE = {};
// Binance отдаёт свечи быстро и без лимитов; чего у него нет (USDT, токены), берём у CoinGecko
const BN_SYM = { bitcoin: 'BTC', ethereum: 'ETH', solana: 'SOL', binancecoin: 'BNB', tron: 'TRX', dogecoin: 'DOGE', litecoin: 'LTC', 'the-open-network': 'GRAM' };
const BN_IV = { '1': ['15m', 96], '7': ['1h', 168], '30': ['4h', 180], '365': ['1d', 365], max: ['1d', 1000] };
async function binanceChart(cgId, days) {
  const sym = BN_SYM[cgId]; if (!sym) return null;
  const [iv, n] = BN_IV[days] || BN_IV['1'];
  const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=${iv}&limit=${n}`);
  if (!r.ok) return null;
  const k = await r.json(), now = Date.now();
  // короткая история (монета недавно на бирже) или старые свечи: пусть рисует CoinGecko
  if (!Array.isArray(k) || k.length < Math.min(n, 365) * .9 || now - k[k.length - 1][6] > 864e5) return null;
  return k.map(x => [Math.min(x[6], now), +x[4]]);
}
const CHART_RANGES = [['1', '1Д'], ['7', '7Д'], ['30', '1М'], ['365', '1Г'], ['max', 'МАКС']];
function priceChart(host, cgId) {
  if (!host || !cgId) return;
  let days = '1', seq = 0;
  host.innerHTML = `<div class="pc"><div class="pc-top"><b class="pc-price">…</b><span class="pc-chg"></span></div><div class="pc-date muted">&nbsp;</div><div class="pc-plot"></div>
    <div class="pc-tabs">${CHART_RANGES.map(([d, t]) => `<button type="button" data-d="${d}"${d === days ? ' class="on"' : ''}>${t}</button>`).join('')}</div></div>`;
  let load;
  const draw = pts => {
    const plot = host.querySelector('.pc-plot'); if (!plot) return;
    if (!pts || pts.length < 2) { plot.innerHTML = '<p class="muted pc-empty">Не удалось загрузить<br><button type="button" class="pc-retry">Повторить</button></p>'; plot.querySelector('.pc-retry').onclick = load; const stale = seq; setTimeout(() => { if (host.isConnected && seq === stale) load(); }, 15000); return; }
    const step = Math.max(1, Math.floor(pts.length / 140)), p = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    const ys = p.map(x => x[1]), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1, W = 340, H = 150;
    const X = i => (i / (p.length - 1)) * W, Y = v => 8 + (1 - (v - lo) / span) * (H - 16);
    const line = p.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x[1]).toFixed(1)).join('');
    const up = p[p.length - 1][1] >= p[0][1], col = up ? 'var(--plus,#34c759)' : 'var(--minus,#ff453a)';
    const chg = (p[p.length - 1][1] / p[0][1] - 1) * 100, last = p[p.length - 1][1];
    host.querySelector('.pc-price').textContent = '$' + fmt(last, last < 0.01 ? 6 : last < 1 ? 4 : 2);
    const c = host.querySelector('.pc-chg'); c.textContent = (chg >= 0 ? '+' : '−') + fmt(Math.abs(chg), 2) + '%'; c.style.color = col;
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="pcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      <path d="${line}L${W} ${H}L0 ${H}Z" fill="url(#pcg)"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg><i class="pc-line"></i><i class="pc-dot" style="background:${col}"></i>`;
    const pr = host.querySelector('.pc-price'), dtEl = host.querySelector('.pc-date'), ln = plot.querySelector('.pc-line'), dot = plot.querySelector('.pc-dot');
    const fp = v => '$' + fmt(v, v < 0.01 ? 6 : v < 1 ? 4 : 2);
    const long = days === '1' ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : days === '7' ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' };
    const move = ev => {
      const b = plot.getBoundingClientRect(), x = Math.min(Math.max((ev.clientX - b.left) / b.width, 0), 1), i = Math.round(x * (p.length - 1));
      pr.textContent = fp(p[i][1]); dtEl.textContent = new Date(p[i][0]).toLocaleString(numLocale(), long);
      const px = (X(i) / W * 100).toFixed(3), py = (Y(p[i][1]) / H * 100).toFixed(3);
      ln.style.cssText = `display:block;left:${px}%`; dot.style.cssText = `display:block;left:${px}%;top:${py}%`;
    };
    const end = () => { pr.textContent = fp(last); dtEl.innerHTML = '&nbsp;'; ln.style.display = dot.style.display = 'none'; };
    plot.onpointerdown = ev => { try { plot.setPointerCapture(ev.pointerId); } catch (e) {} move(ev); };
    plot.onpointermove = move; plot.onpointerup = plot.onpointercancel = plot.onpointerleave = end;
  };
  load = async () => {
    const my = ++seq, key = cgId + days, mem = CHART_CACHE[key];
    if (mem) draw(mem.p);
    if (mem && Date.now() - mem.t < 300000) return;
    // сначала прошлые данные из памяти устройства, потом свежие поверх
    let old = null; try { old = JSON.parse(localStorage.getItem('vxw-chart-' + key)); } catch (x) {}
    if (Array.isArray(old)) old = { t: 0, p: old };
    if (!mem) { if (old?.p?.length > 1) draw(old.p); else { const plot = host.querySelector('.pc-plot'); if (plot) plot.innerHTML = '<div class="pc-load"></div>'; } }
    let pts = await binanceChart(cgId, days).catch(() => null);
    try {
      if (!pts) {
        const url = `https://api.coingecko.com/api/v3/coins/${cgId}/market_chart?vs_currency=usd&days=${days === 'max' ? 365 : days}`;
        let r = null;
        // бесплатный CoinGecko часто отвечает «слишком много запросов»: ждём и пробуем ещё
        for (const pause of [0, 2500, 6000]) {
          if (pause) await new Promise(x => setTimeout(x, pause));
          if (my !== seq || !host.isConnected) return;
          r = await fetch(url).catch(() => null);
          if (r && r.ok) break;
        }
        if (!r || !r.ok) throw 0;
        pts = (await r.json()).prices || [];
      }
      CHART_CACHE[key] = { t: Date.now(), p: pts };
      try { localStorage.setItem('vxw-chart-' + key, JSON.stringify({ t: Date.now(), p: pts.filter((_, i, l) => i % Math.max(1, Math.floor(l.length / 150)) === 0 || i === l.length - 1) })); } catch (e) {}
      if (my === seq && host.isConnected) draw(pts);
    } catch (e) {
      if (my !== seq || !host.isConnected || mem) return;
      draw(old?.p); if (old?.p) { const d = host.querySelector('.pc-date'); if (d) d.textContent = 'Нет связи: показаны прошлые данные'; }
    }
  };
  host.querySelectorAll('.pc-tabs button').forEach(b => b.onclick = () => {
    days = b.dataset.d; host.querySelectorAll('.pc-tabs button').forEach(x => x.classList.toggle('on', x === b)); load();
  });
  load();
}

const COIN_ABOUT = {
  'the-open-network': ['Gram — это родная монета блокчейна The Open Network, связанного с Telegram. Ею платят комиссии сети.',
    [['сайт', 'https://ton.org'], ['документация', 'https://docs.ton.org'], ['github', 'https://github.com/ton-blockchain/ton'], ['telegram', 'https://t.me/toncoin']]],
  tether: ['USDT — стейблкоин компании Tether, его цена привязана к доллару США.', [['сайт', 'https://tether.to']]]
};
const coinAbout = cg => COIN_ABOUT[cg] ? `<h3 class="coin-h">О токене</h3><p class="coin-about">${COIN_ABOUT[cg][0]}</p>` : '';
const coinLinks = cg => !cg ? '' : `<h3 class="coin-h">Ссылки</h3><div class="coin-links">${[...(COIN_ABOUT[cg]?.[1] || []), ['coingecko', `https://www.coingecko.com/ru/coins/${encodeURIComponent(cg)}`]]
  .map(l => `<a href="${l[1]}" target="_blank" rel="noopener">${l[0]}</a>`).join('')}</div>`;
// обзор монеты: капитализация, предложение, объём (CoinGecko)
const CG_INFO = {};
async function coinOverview(host, cgId, tries = 0) {
  if (!host || !cgId) return;
  const again = () => {
    if (!CG_INFO[cgId]) { try { CG_INFO[cgId] = JSON.parse(localStorage.getItem('vxw-cg-' + cgId)) || undefined; } catch (e) {} if (CG_INFO[cgId]) return coinOverview(host, cgId); }
    if (tries < 3) setTimeout(() => { if (host.isConnected) coinOverview(host, cgId, tries + 1); }, 8000);
  };
  try {
    if (!CG_INFO[cgId]) {
      const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${cgId}`);
      if (!r.ok) return again();
      CG_INFO[cgId] = (await r.json())[0];
      try { localStorage.setItem('vxw-cg-' + cgId, JSON.stringify(CG_INFO[cgId])); } catch (e) {}
    }
    const c = CG_INFO[cgId]; if (!c || !host.isConnected) return;
    const n = v => v >= 1e9 ? fmt(v / 1e9, 2) + 'B' : v >= 1e6 ? fmt(v / 1e6, 2) + 'M' : fmt(v, 0);
    const rows = [['Капитализация', c.market_cap, ' $'], ['Общее предложение', c.total_supply, ''], ['Объём в обращении', c.circulating_supply, ''], ['Объём за 24 ч', c.total_volume, ' $']].filter(x => x[1] > 0);
    host.innerHTML = `<h3 class="coin-h">Обзор</h3><div class="coin-card">${rows.map(x => `<div class="coin-line"><span>${x[0]}</span><b>${n(x[1])}${x[2]}</b></div>`).join('')}</div>
      <p class="coin-src">Данные: <a href="https://www.coingecko.com/ru/coins/${encodeURIComponent(cgId)}" target="_blank" rel="noopener">CoinGecko</a></p>`;
  } catch (e) { again(); }
}

/* ---------- токен: «три точки», сведения и сжигание (TEP-74) ---------- */
const jettonById = id => S.jettons.find(x => String(x.jetton.address).toLowerCase() === String(id).toLowerCase());
function tokenMenu(id) {
  const box = document.createElement('div');
  box.className = 'rcv-warn tmenu';
  const key = 'asset:' + (jettonById(id)?.jetton.address || id), hidden = getRowHidden().includes(key);
  box.innerHTML = `<div><button type="button" class="btn" data-m="info">О токене</button><button type="button" class="btn" data-m="hide">${hidden ? 'Показать на главной' : 'Скрыть с главной'}</button>${S.watch ? '' : '<button type="button" class="btn danger" data-m="burn">Сжечь</button>'}<button type="button" class="btn" data-m="">Закрыть</button></div>`;
  app.querySelector('.view')?.appendChild(box);
  box.onclick = e => {
    const b = e.target.closest('[data-m]');
    if (!b && e.target !== box) return;
    box.remove();
    if (b?.dataset.m === 'info') render('tokinfo', id);
    if (b?.dataset.m === 'hide') {
      const off = getRowHidden().filter(k => k !== key);
      try {
        localStorage.setItem('vxw-hidden', JSON.stringify(hidden ? off : [...off, key]));
        if (!hidden) localStorage.setItem('vxw-pins', JSON.stringify(getRowPins().filter(k => k !== key)));
      } catch (e) {}
      toast(hidden ? 'Токен снова на главной' : 'Токен скрыт. Вернуть: «Управление» на главной');
      render('home');
    }
    if (b?.dataset.m === 'burn') { S.burn = { id, amount: '' }; render('burn'); }
  };
}
V.tokinfo = id => {
  const j = jettonById(id); if (!j) return render('home');
  const addr = new TW.utils.Address(j.jetton.address).toString(true, true, true, S.net === 'testnet');
  const row = (k, v) => `<div><span>${k}</span><span>${v}</span></div>`;
  app.innerHTML = `<div class="view">${tronHeader('О токене')}
    <div class="sum">${row('Название', esc(j.jetton.name || '—'))}${row('Тикер', esc(j.jetton.symbol || '—'))}${row('Знаков после запятой', Number(j.jetton.decimals ?? 9))}
      ${row('Проверка', isScamJetton(j) ? SCAM_TAG : j.jetton.verification === 'whitelist' ? 'Проверенный' : 'Не проверен')}<div id="ti-more"></div></div>
    <button type="button" class="rcv-addr cp" id="b-addr">${esc(addr)}</button>
    <p class="muted" id="ti-desc"></p></div>`;
  $('#b-back').onclick = () => render('asset', id);
  $('#b-addr').onclick = () => copy(addr, 'Адрес скопирован');
  get(`/v2/jettons/${encodeURIComponent(j.jetton.address)}`).then(m => {
    const el = $('#ti-more'); if (S.view !== 'tokinfo' || !el) return;
    const supply = Number(m.total_supply) / 10 ** Number(m.metadata?.decimals ?? 9);
    el.outerHTML = row('Всего выпущено', fmt(supply, 2)) + row('Держателей', fmt(m.holders_count || 0, 0)) + row('Можно довыпускать', m.mintable ? 'Да' : 'Нет');
    if (!isScamJetton(j)) $('#ti-desc').textContent = String(m.metadata?.description || '').slice(0, 300);
  }).catch(() => {});
};
V.burn = () => {
  const d = S.burn, j = d && jettonById(d.id); if (!j || S.watch) return render('home');
  const a = assets().find(x => x.id === j.jetton.address);
  app.innerHTML = `<div class="view burnv">${tronHeader('Сжечь токен')}
    <p class="muted">Сожжённые токены уничтожаются навсегда, вернуть их нельзя.</p>
    <div class="field sp-dest"><input id="burn-amt" inputmode="decimal" placeholder="Сколько сжечь" autocomplete="off" value="${esc(d.amount)}"><button type="button" id="sp-mine">Всё</button></div>
    <p class="muted">Баланс: ${esc(exactUnits(a.units, a.decimals))} ${esc(a.symbol)}</p>
    <button class="btn primary" id="b-next">Дальше</button><div class="err" id="err" role="alert"></div></div>`;
  $('#b-back').onclick = () => render('asset', d.id);
  $('#sp-mine').onclick = () => { $('#burn-amt').value = exactUnits(a.units, a.decimals); };
  $('#b-next').onclick = () => {
    const v = $('#burn-amt').value.trim().replace(',', '.');
    const bad = !/^\d+(\.\d+)?$/.test(v) || (v.split('.')[1] || '').length > a.decimals;
    const units = bad ? null : toUnits(v, a.decimals);
    if (bad || units.isZero()) return void ($('#err').textContent = 'Проверь сумму');
    if (units.gt(new TW.utils.BN(String(a.units)))) return void ($('#err').textContent = 'Столько токенов нет');
    if (S.balance < +JETTON_GAS) return void ($('#err').textContent = `Для комиссии нужно ${JETTON_GAS} TON`);
    d.amount = v; render('burnconfirm');
  };
};
/* точная запись баланса из минимальных единиц, без округления */
function exactUnits(units, dec) {
  const s = String(units).padStart(dec + 1, '0');
  return dec ? (s.slice(0, -dec) + '.' + s.slice(-dec)).replace(/\.?0+$/, '') : s;
}
function buildBurn(d, secretKey, seqno) {
  const a = assets().find(x => x.id === d.asset);
  const body = new TW.boc.Cell();
  body.bits.writeUint(0x595f07bc, 32);               // jetton burn
  body.bits.writeUint(0, 64);                        // query_id
  body.bits.writeCoins(toUnits(d.amount, a.decimals));
  body.bits.writeAddress(S.addrObj);                 // сдача газа возвращается мне
  body.bits.writeBit(0);                             // без custom_payload
  // только свой жетон-кошелёк: никаких «сжигающих» адресов
  const jw = new TW.utils.Address(a.wallet).toString(true, true, true, S.net === 'testnet');
  return S.wallet.methods.transfer({ secretKey, toAddress: jw, amount: TW.utils.toNano(JETTON_GAS), seqno, payload: body, sendMode: 3 }).getQuery();
}
const isBurnOf = (act, asset) => act.type === 'JettonBurn' && String(act.JettonBurn?.jetton?.address).toLowerCase() === String(asset).toLowerCase();
const traceFailed = t => !!t && (t.transaction?.success === false || (t.children || []).some(traceFailed));
/* пробный прогон без подписи: поддерживает ли контракт сжигание и сколько это стоит */
async function burnCheck(d) {
  const q = await buildBurn(d, null, await getSeqno());
  const boc = TW.utils.bytesToBase64(await q.toBoc(false));
  const r = await fetchRetry(api() + '/v2/wallet/emulate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ boc, params: [{ address: S.raw, balance: Math.round(Math.max(S.balance, 1) * 1e9) }] }) });
  if (!r.ok) throw new Error('Не получилось проверить контракт, попробуй позже');
  const j = await r.json();
  const ok = !traceFailed(j.trace) && (j.event?.actions || []).some(x => isBurnOf(x, d.asset) && x.status === 'ok');
  if (!ok) throw new Error('Этот токен не даёт себя сжечь: контракт отклоняет операцию. Ничего не отправлено.');
  return Math.max(0, -Number(j.event?.extra || 0)) / 1e9;
}
/* привязанный Telegram подтверждает сжигание настоящих токенов; скам жжётся без него */
const burnNeedsTg = j => !isScamJetton(j) && !!(TG_INIT || spaySession());
async function burnAskTg(symbol, amount, alive) {
  const x = await spayApi('burn_ask', { symbol, amount });
  for (let i = 0; i < 100 && alive(); i++) {
    await new Promise(res => setTimeout(res, 3000));
    const r = await spayApi('burn_poll', { id: x.id });
    if (r.state === 'ok') return true;
    if (r.state === 'no') throw new Error('Сжигание отменено в Telegram');
  }
  if (!alive()) return false;
  throw new Error('Нет подтверждения в Telegram, начни заново');
}
V.burnconfirm = () => {
  const d = S.burn, j = d && jettonById(d.id); if (!j || !d.amount) return render('home');
  const a = assets().find(x => x.id === j.jetton.address), tg = burnNeedsTg(j);
  const draft = { kind: 'burn', asset: a.id, symbol: a.symbol, amount: d.amount };
  const row = (k, v) => `<div><span>${k}</span><span>${v}</span></div>`;
  app.innerHTML = `<div class="view burnv">${tronHeader('Подтверждение')}
    <div class="burn-hero"><div class="ico">${assetLogo(a)}</div><b>−${esc(d.amount)} ${esc(a.symbol)}</b></div>
    <div class="sum">${row('Токен', esc(a.name || a.symbol))}${row('Баланс', `${esc(exactUnits(a.units, a.decimals))} ${esc(a.symbol)}`)}
      ${row('Будет сожжено', `<b>${esc(d.amount)} ${esc(a.symbol)}</b>`)}${row('Комиссия сети', '<span id="fee">считаю…</span>')}</div>
    <p class="muted">Это навсегда. ${tg ? 'Потом подтверди в боте и введи ПИН-код.' : 'Потом введи ПИН-код.'}</p>
    <button class="btn danger" id="b-go" disabled>Сжечь</button><div class="err" id="err" role="alert"></div></div>`;
  const view = app.firstElementChild, alive = () => view.isConnected;
  $('#b-back').onclick = () => render('burn');
  burnCheck(draft).then(fee => {
    if (!alive()) return;
    $('#fee').textContent = `≈ ${fmt(fee, 4)} TON`; $('#b-go').disabled = false;
  }).catch(e => { if (alive()) { $('#fee').textContent = '—'; $('#err').textContent = e.message || String(e); } });
  $('#b-go').onclick = async () => {
    const btn = $('#b-go'); if (btn.disabled) return;
    btn.disabled = true; $('#err').textContent = '';
    try {
      if (tg) {
        $('#err').textContent = 'Жду кнопку в чате с ботом…';
        if (!await burnAskTg(a.symbol, d.amount, alive)) return;
      }
    } catch (e) { if (alive()) { $('#err').textContent = e.message || String(e); btn.disabled = false; } return; }
    let used = false;
    pinPad({ title: 'Введи ПИН-код', sub: `Сжечь ${d.amount} ${a.symbol}`, back: () => render('burnconfirm'),
      check: async pin => {
        let kp;
        try { const words = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(words); words.fill(''); } catch (e) { return false; }
        if (!used) { used = true; burnNow(draft, kp.secretKey); }
        return true;
      } });
  };
};
async function burnNow(d, secretKey) {
  if (S.burning) { secretKey.fill(0); return; }          // повторная отправка невозможна, пока идёт первая
  S.burning = true;
  app.innerHTML = `<div class="view status"><div class="spin"></div><h2>Сжигаю…</h2><p class="muted">Жду подтверждения сети, не отправляй повторно</p></div>`;
  const finish = (state, title, text) => {
    S.burning = false; S.burn = null;
    app.innerHTML = `<div class="view status"><div class="big ${state === 'ok' ? 'ok-state' : state === 'fail' ? 'fail' : ''}">${ic(state === 'ok' ? 'check' : state === 'fail' ? 'x' : 'clock', 36)}</div>
      <h2>${title}</h2><p class="muted">${esc(text)}</p><button class="btn primary" id="b-home">Готово</button></div>`;
    $('#b-home').onclick = () => { S.tab = 'history'; render('home'); refresh(); };
    refresh(); setTimeout(refresh, 12000);
  };
  let sent = false;
  try {
    const events = () => get(`/v2/accounts/${encodeURIComponent(S.raw)}/events?limit=20`).then(r => r.events || []);
    const seen = new Set((await events()).map(e => e.event_id));
    const cell = await buildBurn(d, secretKey, await getSeqno());
    secretKey.fill(0);
    const boc = TW.utils.bytesToBase64(await cell.toBoc(false));
    sent = true;   // дальше сеть могла получить сообщение даже при ошибке связи
    const r = await fetchRetry(api() + '/v2/blockchain/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ boc }) });
    if (!r.ok) { sent = false; throw new Error('Сеть отклонила операцию (' + r.status + ')'); }
    for (let i = 0; i < 30; i++) {
      await new Promise(res => setTimeout(res, S.burnPoll || 3000));
      let list; try { list = await events(); } catch (e) { continue; }
      for (const e of list) {
        if (seen.has(e.event_id) || e.in_progress) continue;
        const act = (e.actions || []).find(x => isBurnOf(x, d.asset));
        if (act?.status === 'ok') { chime('ok'); return finish('ok', 'Сожжено', `${d.amount} ${d.symbol} уничтожены`); }
        if (act) return finish('fail', 'Не сожжено', 'Контракт отклонил сжигание. Токены остались на месте, списана только комиссия.');
      }
    }
    finish('wait', 'Пока не подтверждено', 'Сеть не показала сжигание. Проверь историю и баланс, прежде чем пробовать снова.');
  } catch (e) {
    secretKey.fill(0);
    if (sent) finish('wait', 'Пока не подтверждено', 'Связь прервалась. Проверь историю и баланс, прежде чем пробовать снова.');
    else finish('fail', 'Не получилось', e.message || String(e));
  }
}

/* на компьютере экран монеты в две колонки: слева цена и сведения, справа баланс и история */
function coinColumns() {
  const view = app.querySelector('.view.coin2');
  if (!view || !matchMedia('(min-width:960px)').matches) return;
  const left = document.createElement('div'), right = document.createElement('div');
  left.className = 'cc-l'; right.className = 'cc-r';
  let toRight = false;
  for (const el of [...view.children].slice(2)) {          // первые два — шапка и сеть
    if (el.matches('.coin-h') && el.nextElementSibling?.matches('.coin-card')) toRight = true;
    if (el.matches('.coin-about, #coin-info') || (el.matches('.coin-h') && !el.nextElementSibling?.matches('.coin-card'))) toRight = false;
    if (el.matches('.coin-hh, .coin-hist')) toRight = true;
    (toRight ? right : left).appendChild(el);
  }
  view.append(left, right);
  view.classList.add('two');
}
V.asset = id => {
  id = String(id || 'TON'); S.assetId = id;
  const isTon = id === 'TON', isMkt = id.startsWith('mkt:');
  if (isMkt) {
    const m = (S.market?.list || []).find(c => 'mkt:' + c.id === id), sym = String(m?.symbol || '').toUpperCase();
    if (chnAddrs() && chnInfo(sym)) return render('chncoin', sym);
    if (sym === 'TRX') return render(trxAddr() ? 'trxcoin' : 'tron');
  }
  const low = id.toLowerCase();
  const j = !isTon && !isMkt ? S.jettons.find(x => String(x.jetton.address).toLowerCase() === low) : null;
  const pop = POPULAR.find(t => t.id === low);
  const mkt = isMkt ? (S.market?.list || []).find(c => 'mkt:' + c.id === id) : null;
  const name = isTon ? 'Toncoin' : mkt ? mkt.name : j?.jetton.name || pop?.name || 'Токен';
  const symbol = isTon ? 'TON' : mkt ? mkt.symbol : j?.jetton.symbol || pop?.symbol || '';
  const dec = isTon ? 9 : j?.jetton.decimals ?? pop?.decimals ?? 9;
  const bal = isTon ? S.balance : j ? Number(j.balance) / 10 ** dec : 0;
  const price = isTon ? S.rate.usd : mkt ? mkt.price : j?.price?.prices?.USD ?? S.prices?.[pop?.id];
  const change = isTon ? S.change24 : mkt ? mkt.ch : null;
  const img = mkt ? safeImg(mkt.image) : j ? safeImg(j.jetton.image) : pop ? safeImg(S.popImg[pop.id]) : '';
  const logo = isTon ? TON_LOGO : pop?.logo ? pop.logo() : img ? `<img src="${img}" alt="">` : esc(symbol[0] || '?');
  const chg = Number.isFinite(change) && change != null ? ` <span class="chg ${change >= 0 ? 'plus' : 'minus'}">${change >= 0 ? '+' : '−'}${fmt(Math.abs(change), 2)}%</span>` : '';
  const raw = j ? String(j.jetton.address).toLowerCase() : pop?.id;
  const only = isTon ? e => e.actions?.[0]?.type === 'TonTransfer'
    : isMkt ? () => false
    : e => String(e.actions?.[0]?.JettonTransfer?.jetton?.address || '').toLowerCase() === raw;
  const cg = isTon ? CG_ID.TON : mkt ? mkt.id : pop?.symbol === 'USD₮' ? CG_ID.USDT : '';
  const tile = (id, icon, text, off) => `<button class="tile" id="${id}"${off ? ' disabled' : ''}>${ic(icon, 20)}<span>${text}</span></button>`;
  app.innerHTML = `<div class="view coin2">${j ? tronHeader(name).replace('<span></span>', '<button class="round" id="a-menu" type="button" aria-label="Ещё">⋯</button>') : tronHeader(isTon ? 'Gram' : name)}
    <p class="coin-net${isMkt ? '' : ' net-ton'}">${isMkt ? esc(symbol) : ''}</p>
    <div class="coin-id"><div class="ico coin-ico">${logo}</div><div><b>${esc(isTon ? 'Gram' : name)}</b><small>${esc(isMkt ? symbol : 'TON')}</small></div></div>
    ${cg ? '<div id="pchart"></div>' : price ? `<p class="coin-price">$${fmt(price, price < 0.01 ? 6 : price < 1 ? 4 : 2)}${chg}</p>` : ''}
    ${isMkt ? `<div class="note">Здесь только цена ${esc(symbol)}. Монеты, которые кошелёк умеет хранить, есть в списке «Получить».</div>` : `
    <h3 class="coin-h">Ваш баланс</h3>
    <div class="coin-card">
      <div class="coin-row"><div class="ico">${logo}</div><div><b>${S.hide ? '••••' : fmt(bal, Math.min(dec, 4))} ${esc(symbol)}</b><small>${price ? (S.hide ? '••••' : `${fmt(bal * price, 2)} $`) : ''}</small></div></div>
      ${isTon ? `<button type="button" class="coin-row" id="a-stake"><div class="ico">${ic('up', 20)}</div><div><b>Стейкинг GRAM</b></div>${ic('chev', 16)}</button>` : ''}
    </div>
    <div class="tiles">${tile('a-send', 'up', 'Отправить', !bal)}${tile('a-recv', 'down', 'Получить')}${tile('a-swap', 'swap', 'Обмен')}${tile('a-addr', 'copy', 'Адрес')}</div>`}
    <div class="coin-hh"><h3 class="coin-h">История транзакций</h3><button type="button" id="a-all">Смотреть все</button></div>
    <div class="list coin-hist">${historyHtml(only, isMkt ? 'Истории нет' : `Операций с ${esc(symbol)} пока нет`)}</div>
    ${coinAbout(cg)}
    <div id="coin-info"></div>
    ${coinLinks(cg)}
  </div>`;
  $('#b-back').onclick = () => render('home');
  { const m = $('#a-menu'); if (m) m.onclick = () => tokenMenu(j.jetton.address); }
  coinColumns();
  priceChart($('#pchart'), cg);
  coinOverview($('#coin-info'), cg);
  { const sw = $('#a-swap'); if (sw) { sw.onclick = () => { S.swap = isTon ? { from: 'TON', to: POPULAR[0].id, amount: '', slip: 0.01 } : null; render('swap'); }; $('#a-addr').onclick = () => copy(S.addr, 'Адрес скопирован'); } }
  { const st = $('#a-stake'); if (st) st.onclick = openStake; }
  app.querySelectorAll('.coin-hist .item.ev').forEach((el, i) => { if (i > (matchMedia('(min-width:960px)').matches ? 7 : 2)) el.remove(); });
  $('#a-all').onclick = () => { S.tab = 'history'; render('home'); };
  { const sb = $('#a-send'); if (sb) sb.onclick = () => { S.draft = null; render('send', isTon ? 'TON' : j?.jetton.address); }; }
  { const rb = $('#a-recv'); if (rb) rb.onclick = () => render('receive'); }
  app.querySelectorAll('.item.ev').forEach(el => el.onclick = () => render('tx', S.events[+el.dataset.i]));
  bindHistoryTools();
};

V.receiveTon = () => {
  const uahTon = S.net === 'testnet' ? 0 : S.rate.uah || 0;
  let cur = 'TON';
  app.innerHTML = `<div class="view rcv">
    <div class="sheet-head"><button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button><h2>Получить</h2><span></span></div>
    <div class="rcv-card">
      <div class="qr" id="qr"></div>
      <p class="rcv-name">${esc(walletName())}</p>
      <p class="rcv-addr">${esc(S.addr)}</p>
    </div>
    <div class="rcv-actions">
      <button class="btn primary" id="b-copy">${ic('copy', 18)}<span>Копировать</span></button>
      <button class="btn" id="b-shareaddr">${ic('send', 18)}<span>Поделиться</span></button>
    </div>
    ${S.tonName ? `<button class="addr-box" id="b-copyname" aria-label="Скопировать имя">
      <span class="addr-text">${esc(S.tonName)}</span>
      <span class="addr-act">${ic('copy', 18)}<small>Имя ${esc(nameZone(S.tonName))}</small></span>
    </button>` : ''}
    <div class="box amount">
      <div class="box-main"><small>Запросить сумму (необязательно)</small><input id="amt" inputmode="decimal" placeholder="0"></div>
      ${uahTon ? '<button type="button" class="pill" id="b-rcur">TON</button>' : '<span class="pill">TON</span>'}
    </div>
    <p class="muted" id="rcv-conv">Сюда приходят TON, USDT и любые токены сети TON</p>
  </div>`;
  const nano = () => {
    const v = $('#amt').value.trim().replace(',', '.');
    if (!/^\d+(\.\d{1,9})?$/.test(v) || !(+v > 0)) return '';
    return TW.utils.toNano(cur === 'TON' ? v : (+v / uahTon).toFixed(9)).toString();
  };
  const link = () => { const n = nano(); return `ton://transfer/${S.addr}` + (n ? `?amount=${n}` : ''); };
  const draw = () => {
    const n = nano();
    $('#rcv-conv').textContent = n && cur === 'UAH' ? `≈ ${fmt(Number(n) / 1e9, 4)} TON` : n && uahTon ? `≈ ${fmt(Number(n) / 1e9 * uahTon, 2)} ${SIGN}` : 'Сюда приходят TON, USDT и любые токены сети TON';
    if (!window.qrcode) return;
    const q = qrcode(0, 'M'); q.addData(link()); q.make();
    $('#qr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
  };
  draw();
  $('#amt').oninput = draw;
  const rc = $('#b-rcur'); if (rc) rc.onclick = () => { cur = cur === 'TON' ? 'UAH' : 'TON'; rc.textContent = cur === 'UAH' ? FC : cur; draw(); };
  rcvWarn('GRAM, USDT и токены этой сети', 'The Open Network');
  $('#b-back').onclick = () => render(S.rcvFrom || 'receive');
  { const bn = $('#b-copyname'); if (bn) bn.onclick = () => copy(S.tonName, 'Имя скопировано'); }
  $('#b-copy').onclick = () => copy(S.addr, 'Адрес скопирован');
  $('#b-shareaddr').onclick = () => {
    const text = nano() ? link() : S.addr;
    if (window.NativeApp?.share) NativeApp.share(text);
    else if (navigator.share) navigator.share({ text }).catch(() => {});
    else copy(text, 'Скопировано');
  };
};


/* ---------- активы и переводы ---------- */
const MIN_TON_SEND = 0.05;   // минимальная сумма отправки TON
const JETTON_GAS = '0.05';   // уходит на газ токен-перевода, неизрасходованное возвращается
function assets() {
  return [{ id: 'TON', symbol: 'TON', name: 'Toncoin', balance: S.balance, decimals: 9, image: '' }]
    .concat(S.jettons.map(j => ({
      id: j.jetton.address, symbol: j.jetton.symbol || '?', name: j.jetton.name || '', decimals: j.jetton.decimals ?? 9,
      balance: Number(j.balance) / 10 ** (j.jetton.decimals ?? 9), units: j.balance,
      image: j.jetton.image, wallet: j.wallet_address?.address
    })));
}
function toUnits(str, dec) {
  const [i, f = ''] = str.split('.');
  return new TW.utils.BN((i + f.padEnd(dec, '0').slice(0, dec)).replace(/^0+(?=\d)/, ''));
}
async function buildTransfer(d, secretKey, seqno) {
  if (d.kind === 'nft') return buildNftTransfer(d, secretKey, seqno);
  if (d.kind === 'swap') return buildSwap(d, secretKey, seqno);
  if (d.asset === 'TON') {
    return S.wallet.methods.transfer({
      secretKey, toAddress: d.to, amount: d.all ? 0 : TW.utils.toNano(d.amount),
      seqno, payload: d.comment || '', sendMode: d.all ? 128 : 3   // 128 = отправить весь баланс, комиссия из него
    }).getQuery();
  }
  const a = assets().find(x => x.id === d.asset);
  const C = TW.boc.Cell, body = new C();
  body.bits.writeUint(0x0f8a7ea5, 32);                 // jetton transfer
  body.bits.writeUint(0, 64);                          // query_id
  body.bits.writeCoins(toUnits(d.amount, a.decimals));
  body.bits.writeAddress(new TW.utils.Address(d.to)); // получатель
  body.bits.writeAddress(S.addrObj);                   // сдача газа возвращается мне
  body.bits.writeBit(0);                               // без custom_payload
  body.bits.writeCoins(new TW.utils.BN(1));            // 1 нанотон: минимум, чтобы получатель увидел перевод
  if (d.comment) { const cm = new C(); cm.bits.writeUint(0, 32); cm.bits.writeString(d.comment); body.bits.writeBit(1); body.refs.push(cm); }
  else body.bits.writeBit(0);
  const jw = new TW.utils.Address(a.wallet).toString(true, true, true, S.net === 'testnet');
  return S.wallet.methods.transfer({ secretKey, toAddress: jw, amount: TW.utils.toNano(JETTON_GAS), seqno, payload: body, sendMode: 3 }).getQuery();
}

function assetLogo(x) {
  if (x.id === 'TON') return TON_LOGO;
  const pop = POPULAR.find(t => t.id === String(x.id).toLowerCase());
  if (pop?.logo) return pop.logo();
  return safeImg(x.image) ? `<img src="${safeImg(x.image)}" alt="">` : esc((x.symbol || '?')[0]);
}
function priceUsd(x) {
  if (x.id === 'TON') return S.rate.usd || 0;
  const j = S.jettons.find(z => z.jetton.address === x.id);
  return j?.price?.prices?.USD || S.prices?.[String(x.id).toLowerCase()] || 0;
}
/* ---------- отправка: сначала монета, потом сеть (только если их несколько) ---------- */
function sendOptions() {
  const out = [];
  const add = (k, sym, name, logo, net, bal, go) => { if (bal > 0) out.push({ k, sym, name, logo, net, bal, go }); };
  const ton = id => () => { const p = S.pickKeep || {}; S.pickKeep = null; S.draft = { ...p, asset: id }; render('send'); };
  const trx = token => () => { S.trx = { token, to: '', amount: '' }; render('trxsend'); };
  add('GRAM', 'GRAM', 'Gram', TON_LOGO, 'ton', S.balance, ton('TON'));
  for (const j of S.jettons) {
    if (isScamJetton(j)) continue;
    const a = assets().find(x => x.id === j.jetton.address), usdt = a.id === POPULAR[0].id;
    add(usdt ? 'USDT' : a.id, usdt ? 'USDT' : a.symbol, usdt ? 'Tether' : a.name, usdt ? USDT_LOGO : assetLogo(a), 'ton', a.balance, ton(a.id));
  }
  if (trxOn() && trxAddr() && TRXS.ok) {
    add('USDT', 'USDT', 'Tether', USDT_LOGO, 'trc', Number(TRXS.usdt) / 1e6, trx('USDT'));
    add('TRX', 'TRX', 'TRON', TRON_LOGO, 'trc', Number(TRXS.trx) / 1e6, trx('TRX'));
  }
  if (chnAddrs()) for (const [id, sym, sub, net] of CH_ROWS) {
    const v = CHS.v[id]; if (v === undefined || !CSEND.can(id)) continue;
    const c = CH_COINS.find(x => x.k === sym);
    add(sym, sym, c ? c.name : sub, c ? c.logo() : LOGOS[sym], net, Number(v) / 10 ** CHN.DEC[id], () => { S.chn = { id, to: '', amount: '', max: false }; render('chnsend'); });
  }
  return out;
}
V.sendpick = coin => {
  const all = sendOptions();
  const nets = coin ? all.filter(o => o.k === coin) : [];
  const row = (key, logo, title, sub, right) => `<div class="item tap" data-rc="${esc(key)}"><div class="ico">${logo}</div><div class="mid"><b>${esc(title)}</b><small>${esc(sub)}</small></div><div class="right">${right}</div></div>`;
  const keys = [...new Set(all.map(o => o.k))];
  const rows = coin
    ? nets.map((o, i) => row(String(i), o.logo, CH_NET[o.net]?.name || 'TON', o.sym, hid(fmtAmt(o.bal))))
    : keys.map(k => { const l = all.filter(o => o.k === k); return row(k, l[0].logo, l[0].sym, l[0].name, hid(fmtAmt(l.reduce((n, o) => n + o.bal, 0)))); });
  app.innerHTML = `<div class="view send rcv">${tronHeader(coin ? 'Выбери сеть' : 'Отправить')}
    ${coin ? '' : '<input class="pick-q" placeholder="Поиск" autocomplete="off" aria-label="Поиск">'}
    ${rows.length ? `<div class="list pick-list">${rows.join('')}</div>` : '<div class="empty">На кошельке пока нет монет</div>'}</div>`;
  $('#b-back').onclick = () => coin ? render('sendpick') : render('home');
  const q = app.querySelector('.pick-q');
  if (q) q.oninput = () => app.querySelectorAll('[data-rc]').forEach(el => el.hidden = !el.textContent.toLowerCase().includes(q.value.trim().toLowerCase()));
  app.querySelectorAll('[data-rc]').forEach(el => el.onclick = () => {
    if (coin) return nets[+el.dataset.rc].go();
    const l = all.filter(o => o.k === el.dataset.rc);
    if (l.length === 1) l[0].go(); else render('sendpick', el.dataset.rc);
  });
  const again = () => { if (S.view === 'sendpick' && !coin && !q?.value && sendOptions().length !== all.length) render('sendpick'); };
  chnLoad().then(again);
  if (trxOn() && trxAddr() && !TRXS.ok && !TRXS.loading) { TRXS.loading = true; tronLoad().finally(() => { TRXS.loading = false; again(); }); }
};

V.send = preset => {
  const d = S.draft || { asset: preset || 'TON' };
  const list = assets();
  const cur = list.find(x => x.id === d.asset) || list[0];
  const px = priceUsd(cur);
  const uahK = S.rate.usd && S.rate.uah ? S.rate.uah / S.rate.usd : 0;
  let fiat = px > 0 ? d.fiat || '' : '';
  const unit = () => fiat === 'UAH' ? px * uahK : px;
  app.innerHTML = `<div class="view sheet send sform">
    <div class="sheet-head">
      <button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button>
      <h2>Отправить ${esc(cur.symbol)}</h2>
      <button class="round" id="b-close" aria-label="Закрыть">${ic('x', 18)}</button>
    </div>
    <div class="box addr">
      <div class="box-main"><small>Адрес или имя</small><textarea id="to" rows="1" autocomplete="off" autocapitalize="off" spellcheck="false">${esc(d.to || '')}</textarea></div>
      <button class="pill" id="b-paste" type="button">Вставить</button>
      ${canScan() ? `<button class="pill" id="b-scanto" type="button" aria-label="Сканировать QR">${ic('scan', 20)}</button>` : ''}
      ${window.NativeApp?.scan ? `<button class="round qr" id="b-qr" type="button" aria-label="Сканировать QR">${ic('scan', 20)}</button>` : ''}
    </div>
    <div id="fav"></div>
    ${sendPickList().length ? `<div class="recents">${sendPickList().map(r => `<button type="button" class="chip-btn${r.fav ? ' fav' : ''}" data-to="${esc(r.addr)}">${r.fav ? '★ ' : ''}${esc(r.name)}</button>`).join('')}</div>` : ''}
    <div class="box amount">
      <div class="box-main"><input id="amt" inputmode="decimal" placeholder="Сумма" aria-label="Сумма" value="${esc(d.amountInput || d.amount || '')}"></div>
      <button class="asset-pill" id="b-asset" type="button"><span class="ico sm">${assetLogo(cur)}</span><b>${esc(fiat || cur.symbol)}</b>${ic('updown', 16)}</button>
    </div>
    <div class="under">
      <button type="button" class="conv" id="b-conv" ${px ? '' : 'disabled'}><span id="conv">—</span>${px ? ic('updown', 14) : ''}</button>
      <span class="left-max"><span id="left"></span> <button type="button" id="b-max">МАКС</button></span>
    </div>
    <div class="box"><div class="box-main"><input id="cmt" value="${esc(d.comment || '')}" maxlength="120" placeholder="Комментарий"></div></div>
    <div class="err" id="err"></div>
    <div class="sheet-foot"><button class="btn primary" id="b-next" disabled>Продолжить</button></div>
    <div class="picker" id="picker" hidden><div class="picker-card">
      <div class="sheet-head"><span></span><h2>Валюта</h2><button class="round" id="b-pclose" aria-label="Закрыть">${ic('x', 18)}</button></div>
      ${list.map(x => `<button type="button" class="item tap" data-pick="${esc(x.id)}"><div class="ico">${assetLogo(x)}</div>
        <div class="mid"><b>${esc(x.name || x.symbol)}</b><small>${esc(x.symbol)}</small></div><div class="right">${fmt(x.balance, 4)}</div></button>`).join('')}
    </div></div>
  </div>`;
  const ta = $('#to');
  const grow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  const fromLink = () => {
    const m = ta.value.trim().match(/^ton:\/\/transfer\/([\w-]{48})(?:\?(.*))?$/i);
    if (!m) return;
    const q = new URLSearchParams(m[2] || ''), a = q.get('amount'), text = q.get('text');
    ta.value = m[1];
    if (cur.id === 'TON' && /^\d+$/.test(a || '')) { fiat = ''; $('#b-asset b').textContent = cur.symbol; $('#amt').value = String(Number(a) / 1e9); }
    if (text) $('#cmt').value = text.slice(0, 120);
  };
  const fromDomain = () => {
    const name = ta.value.trim().toLowerCase();
    clearTimeout(S.dnsTimer);
    if (!/^[a-z0-9-]{4,126}\.ton$/.test(name) || S.net === 'testnet') return;
    S.dnsTimer = setTimeout(async () => {
      let raw = '';
      try { raw = (await get(`/v2/dns/${encodeURIComponent(name)}/resolve`)).wallet?.address || ''; } catch (e) {}
      if (!ta.isConnected || ta.value.trim().toLowerCase() !== name) return;
      if (!raw) { $('#err').textContent = `${name}: адрес не найден`; return; }
      ta.value = friendly(raw, false); grow(); check(); toast(`${name} найден, проверь адрес`);
    }, 700);
  };
  grow(); ta.oninput = () => { fromLink(); fromDomain(); grow(); check(); };
  // звёздочка «в избранное» под адресом
  let favShown = null;
  const favRow = () => {
    const addr = $('#to').value.trim(), ok = TW.utils.Address.isValid(addr), c = ok ? findContact(addr) : null;
    const key = ok ? addr + !!c?.fav : '';
    if (key === favShown) return;
    favShown = key;
    $('#fav').innerHTML = ok ? `<button type="button" class="fav-btn${c?.fav ? ' on' : ''}" id="b-fav">${c?.fav ? '★ В избранном' : '☆ В избранное'}</button>` : '';
    if (!ok) return;
    $('#b-fav').onclick = () => {
      if (c?.fav) { saveContact(c.addr, c.name, false); return redraw(); }
      $('#fav').innerHTML = `<div class="fav-edit"><input id="fav-name" maxlength="24" placeholder="Имя получателя" value="${esc(c?.name || '')}"><button type="button" class="pill" id="fav-ok">Сохранить</button></div>`;
      $('#fav-name').focus();
      $('#fav-ok').onclick = () => { const n = $('#fav-name').value.trim(); if (!n) return toast('Введи название'); saveContact(c?.addr || addr, n, true); redraw(); };
    };
  };
  const redraw = () => { S.draft = { ...keep(), asset: cur.id }; V.send(); };
  const qr = $('#b-qr'); if (qr) qr.onclick = () => scanQR(handleScan);
  // сумма в токенах из поля ввода (поле может быть в USD)
  const tokenAmount = () => {
    const raw = $('#amt').value.trim().replace(',', '.');
    if (!raw || !(+raw > 0)) return '';
    if (!fiat) return raw;
    const t = +raw / unit(); return String(Math.floor(t * 10 ** Math.min(cur.decimals, 9)) / 10 ** Math.min(cur.decimals, 9));
  };
  const check = () => {
    const amt = tokenAmount(), n = +amt || 0;
    $('#conv').textContent = !px ? '' : fiat ? `${fmt(n, 6)} ${cur.symbol}` : uahK ? `≈ ${fmt(n * px * uahK, 2)} ${SIGN} · $${fmt(n * px, 2)}` : `≈ $${fmt(n * px, 2)}`;
    favRow();
    const left = Math.max(0, cur.balance - n);
    $('#left').textContent = `Останется: ${fmt(left, 6)} ${cur.symbol}`;
    $('#left').classList.toggle('over', n > cur.balance);
    const tooSmall = cur.id === 'TON' && n > 0 && n < MIN_TON_SEND;
    $('#err').textContent = tooSmall ? `Минимум ${MIN_TON_SEND} TON` : '';
    const toVal = $('#to').value.trim();
    const okTo = TW.utils.Address.isValid(toVal) || /\.(ton|t\.me)$/i.test(toVal);
    $('#b-next').disabled = !(okTo && n > 0 && n <= cur.balance && !tooSmall);
  };
  const keep = () => ({ to: $('#to').value.trim(), amountInput: $('#amt').value.trim(), comment: $('#cmt').value, fiat });
  $('#amt').oninput = () => { check(); };
  $('#b-back').onclick = () => { S.draft = null; render('home'); };
  $('#b-close').onclick = () => { S.draft = null; render('home'); };
  app.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { ta.value = b.dataset.to; grow(); check(); $('#amt').focus(); });
  $('#b-paste').onclick = async () => { try { ta.value = (await navigator.clipboard.readText()).trim(); fromLink(); fromDomain(); grow(); check(); } catch (e) { toast('Браузер не дал прочитать буфер. Вставь вручную'); } };
  { const bsc = $('#b-scanto'); if (bsc) bsc.onclick = () => { S.draft = Object.assign({}, keep(), { asset: cur.id }); openScanner(handleScan); }; }
  $('#b-asset').onclick = () => { const k = keep(); S.pickKeep = { to: k.to, comment: k.comment }; render('sendpick'); };
  $('#b-pclose').onclick = () => { $('#picker').hidden = true; };
  app.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { S.draft = { ...keep(), amountInput: '', fiat: '', asset: b.dataset.pick }; V.send(); });
  $('#b-conv').onclick = () => {
    if (!px) return;
    const t = tokenAmount();
    // по кругу: токен → гривны → доллары
    fiat = !fiat ? (uahK ? 'UAH' : 'USD') : fiat === 'UAH' ? 'USD' : '';
    $('#amt').value = !t ? '' : fiat ? String(Math.round(+t * unit() * 100) / 100) : t;
    $('#b-asset b').textContent = fiat === 'UAH' ? FC : fiat || cur.symbol;
    check();
  };
  $('#b-max').onclick = () => {
    const max = cur.id === 'TON' ? cur.balance : (cur.units ? Number(cur.units) / 10 ** cur.decimals : 0);
    fiat = ''; $('#b-asset b').textContent = cur.symbol;
    $('#amt').value = String(max); check();
  };
  check();
  if (!d.to) ta.focus();
  $('#b-next').onclick = async () => {
    let to = $('#to').value.trim(); const comment = $('#cmt').value, amount = tokenAmount();
    const err = m => { $('#err').textContent = m; };
    let shownName = '';
    if (!TW.utils.Address.isValid(to)) {
      if (/\.(ton|t\.me)$/i.test(to)) {
        $('#b-next').disabled = true;
        const resolved = await resolveTon(to).catch(() => null);
        $('#b-next').disabled = false;
        if (!resolved) return err('Имя не найдено');
        shownName = to; to = resolved;
      } else return err('Неверный адрес');
    }
    const A = new TW.utils.Address(to);
    if (A.isUserFriendly && A.isTestOnly) return err('Это адрес тестовой сети');
    if (A.toString(false).toLowerCase() === S.raw) return err('Это твой собственный адрес');
    const re = new RegExp(`^\\d+(\\.\\d{1,${cur.decimals}})?$`);
    if (!re.test(amount) || !(Number(amount) > 0)) return err('Введи сумму');
    if (cur.id === 'TON') {
      if (Number(amount) < MIN_TON_SEND) return err(`Минимальная сумма отправки — ${MIN_TON_SEND} TON`);
      if (Number(amount) > cur.balance) return err('Недостаточно TON');
    } else {
      if (toUnits(amount, cur.decimals).gt(new TW.utils.BN(cur.units))) return err(`Недостаточно ${cur.symbol}`);
      if (S.balance < +JETTON_GAS) return err(`Нужно ${JETTON_GAS} TON на газ, остаток вернётся`);
    }
    let dest = to, inactive = false, scamTo = false;
    $('#b-next').disabled = true;
    try { const acc = await get(`/v2/accounts/${encodeURIComponent(to)}`); inactive = acc.status !== 'active'; scamTo = !!acc.is_scam; }
    catch (e) { inactive = String(e.message).includes('404'); }
    $('#b-next').disabled = false;
    // неактивному кошельку отправляем без возврата, иначе TON отскочит и комиссия пропадёт
    if (cur.id === 'TON' && inactive && A.isUserFriendly && A.isBounceable) dest = A.toString(true, true, false, S.net === 'testnet');
    S.draft = { asset: cur.id, symbol: cur.symbol, to: dest, shown: shownName || to, inactive, scamTo, amount, amountInput: $('#amt').value.trim(), fiat, comment,
      all: cur.id === 'TON' && Number(amount) === cur.balance,
      similar: similarTo(A), fresh: !knownRecipients().includes(A.toString(false).toLowerCase()),
      drain: cur.id === 'TON' ? Number(amount) === cur.balance : toUnits(amount, cur.decimals).eq(new TW.utils.BN(cur.units)) };
    render('confirmSend');
  };
};

V.confirmSend = () => {
  const d = S.draft, isTon = d.asset === 'TON';
  const uah = v => S.rate.uah ? ` (≈ ${fmt(v * S.rate.uah, 2)} ${SIGN})` : '';
  const cur = assets().find(x => x.id === d.asset) || { id: d.asset, symbol: d.symbol };
  const usd = priceUsd(cur) * +d.amount;
  app.innerHTML = `<div class="view send cf cfs">
    <div class="cf-bar"><button class="round" id="b-back" aria-label="Назад">${ic('back', 20)}</button><h3>Отправить</h3><button class="round" id="b-close" aria-label="Закрыть">${ic('x', 20)}</button></div>
    <div class="cf-head"><div class="cf-logo">${assetLogo(cur)}</div><h2 class="sub">Отправка ${esc(d.symbol)}</h2></div>
    ${d.scamTo ? '<div class="note scam-note"><b>Осторожно: адрес помечен как мошеннический.</b> Отправляй, только если точно знаешь получателя — вернуть перевод будет нельзя.</div>' : ''}
    <div class="cf-card">
      <div class="cf-row"><span>Кошелёк</span><b>${esc(walletName())}</b></div>
      <div class="cf-to"><span>Получатель</span>${contactName(d.to) ? `<b>${esc(contactName(d.to))}</b>` : ''}${d.shown && d.shown !== d.to ? `<b>${esc(d.shown)}</b>` : ''}<b class="addr">${esc(d.to)}</b></div>
      <div class="cf-row"><span>Комиссия</span><b id="fee">считаю…</b></div>
      <div class="cf-row"><span>${d.all ? 'Весь баланс' : 'Сумма'}</span><b>${esc(d.amount)} ${esc(d.symbol)}${usd ? `<small>${fmt(usd, 2)} $${S.rate.uah && S.rate.usd ? ` · ${fmt(usd / S.rate.usd * S.rate.uah, 2)} ${SIGN}` : ''}</small>` : ''}</b></div>
      ${d.comment ? `<div class="cf-row"><span>Комментарий</span><b class="user-text">${esc(d.comment)}</b></div>` : ''}
      <div class="cf-row" ${d.all ? '' : 'hidden'}><span>${d.all ? 'Получатель получит' : 'Всего спишется'}</span><b id="total">—</b></div>
    </div>
    ${d.similar ? `<div class="note scam-note"><b>Адрес похож на знакомый, но это другой.</b> Знакомый: ${esc(d.similar)}</div>
    <label class="drain-ok"><input type="checkbox" id="sim-ok"> <span>Адрес проверен полностью</span></label>` : d.fresh ? '<div class="note">Ты ещё не отправлял(а) на этот адрес.</div>' : ''}
    ${d.drain ? `<div class="note scam-note"><b>Списывается весь баланс ${esc(d.symbol)}.</b> После перевода на кошельке ничего не останется.</div>
    <label class="drain-ok"><input type="checkbox" id="drain-ok"> <span>Да, отправить всё</span></label>` : ''}
    <div class="err" id="err"></div>
    <div class="cf-foot">
      ${contactName(d.to) ? '' : '<button class="cf-save" id="b-save">Сохранить получателя</button>'}
      <button class="btn primary" id="b-go" ${d.drain || d.similar ? 'disabled' : ''}>Отправить</button>
    </div>
  </div>`;
  $('#b-back').onclick = () => render('send');
  $('#b-close').onclick = () => render('home');
  let noFunds = false;
  const boxes = ['#drain-ok', '#sim-ok'].map(q => $(q)).filter(Boolean);
  const gate = () => { $('#b-go').disabled = noFunds || boxes.some(b => !b.checked); };
  boxes.forEach(b => b.onchange = gate);
  const bSave = $('#b-save');
  if (bSave) bSave.onclick = () => {
    bSave.outerHTML = `<label class="field"><small class="lbl">Имя получателя</small><input id="cname" maxlength="24" autocomplete="off" spellcheck="false" placeholder="Например, Биржа"></label><button class="btn" id="b-save2">Сохранить в книгу</button>`;
    const inp = $('#cname'); if (inp) inp.focus();
    $('#b-save2').onclick = () => { const n = $('#cname').value.trim(); if (!n) return; saveContact(d.to, n); render('confirmSend'); };
  };
  estimateFee(d).then(fee => {
    d.feeVal = fee;
    if (S.view !== 'confirmSend') return;
    $('#fee').textContent = `${fmt(fee, 6)} TON${uah(fee)}`;
    if (d.all) $('#total').textContent = `${fmt(Math.max(0, +d.amount - fee), 6)} TON`;
    else if (isTon) $('#total').textContent = `${fmt(+d.amount + fee, 6)} TON${uah(+d.amount + fee)}`;
    else $('#total').textContent = `${esc(d.amount)} ${d.symbol} + ${fmt(fee, 6)} TON`;
    const need = isTon ? (d.all ? fee : +d.amount + fee) : Math.max(fee, +JETTON_GAS);
    if (need > S.balance) { $('#err').textContent = 'С учётом комиссии не хватает TON. Уменьши сумму или нажми «всё».'; noFunds = true; $('#b-go').disabled = true; }
  }).catch(() => { if (S.view === 'confirmSend') { $('#fee').textContent = 'не удалось рассчитать, будет списана только плата сети'; $('#total').textContent = `${esc(d.amount)} ${esc(d.symbol)} + плата сети`; } });
  $('#b-go').onclick = () => pinPad({
    title: 'Подтверди перевод', sub: `${d.amount} ${d.symbol} → ${short(d.to)}`, throttle: true,
    back: () => render('confirmSend'),
    check: async pin => {
      let kp;
      try { const w = await decryptWords(pin); kp = await MN.mnemonicToKeyPair(w); w.fill(''); } catch (e) { return false; }
      sendNow(kp.secretKey); return true;
    }
  });
};

async function getSeqno() {
  try { return (await get(`/v2/wallet/${encodeURIComponent(S.raw)}/seqno`)).seqno || 0; }
  catch (e) { if (String(e.message).includes('404')) return 0; throw e; }
}

/* Комиссия: перевод с пустой подписью прогоняется в эмуляторе TonAPI.
   Настоящий ключ для этого не используется и никуда не уходит. */
async function estimateFee(d) {
  const seqno = await getSeqno();
  const q = await buildTransfer(d, null, seqno);
  const boc = TW.utils.bytesToBase64(await q.toBoc(false));
  const need = d.kind ? +d.attach : d.asset === 'TON' ? +d.amount : +JETTON_GAS;
  const balance = Math.round((d.all ? S.balance : Math.max(S.balance, need + 1)) * 1e9);
  const r = await fetchRetry(api() + '/v2/wallet/emulate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ boc, params: [{ address: S.raw, balance }] })
  });
  if (!r.ok) throw new Error('emulate ' + r.status);
  const j = await r.json();
  let extra = Number(j.event?.extra);
  if (!Number.isFinite(extra)) throw new Error('no fee');
  // для «весь баланс» extra включает отправленную сумму — берём комиссию из трейса
  if (d.all) extra = -Number(j.trace?.transaction?.total_fees || 0);
  return Math.max(0, -extra) / 1e9;
}

async function sendNow(secretKey) {
  const d = S.draft;
  app.innerHTML = `<div class="view status"><div class="spin"></div><h2>Отправляю…</h2><p class="muted" id="st">Подписываю перевод</p></div>`;
  const st = m => { const el = document.getElementById('st'); if (el) el.textContent = m; };
  try {
    const raw = encodeURIComponent(S.raw);
    const seqno = await getSeqno();
    const cell = await buildTransfer(d, secretKey, seqno);
    secretKey.fill(0);
    const boc = TW.utils.bytesToBase64(await cell.toBoc(false));
    st('Отправляю в сеть');
    const r = await fetchRetry(api() + '/v2/blockchain/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ boc }) });
    if (!r.ok) throw new Error('Сеть отклонила перевод (' + r.status + ')');
    st('Жду подтверждения сети (обычно 5–15 секунд)');
    let done = false;
    for (let i = 0; i < 30 && !done; i++) {
      await new Promise(res => setTimeout(res, 2000));
      try { const s2 = (await get(`/v2/wallet/${raw}/seqno`)).seqno; if (s2 > seqno) done = true; } catch (e) {}
    }
    S.draft = null;
    if (done) chime('ok');
    app.innerHTML = `<div class="view status"><div class="big ${done ? 'ok-state' : ''}">${ic(done ? 'check' : 'clock', 36)}</div>
      <h2>${done ? (d.kind === 'swap' ? 'Обмен отправлен' : 'Отправлено') : 'Перевод отправлен в сеть'}</h2>
      <p class="muted">${done ? (d.doneText ? esc(d.doneText) : `${esc(d.amount)} ${esc(d.symbol)} ушли на ${esc(short(d.shown || d.to))}`) : 'Подтверждение задерживается. Проверь историю через минуту'}</p>
      ${done && !d.kind ? `<div class="cf-card done-card">
        <div class="cf-row"><span>Отправитель</span><b>${esc(walletName())}</b></div>
        <div class="cf-row"><span>Получатель</span><b>${esc(short(d.shown || d.to))}</b></div>
        ${d.feeVal != null ? `<div class="cf-row"><span>Комиссия</span><b>${fmt(d.feeVal, 6)} TON</b></div>` : ''}
        <div class="cf-row"><span>Обозреватель</span><b><a href="${S.net === 'testnet' ? 'https://testnet.tonviewer.com/' : 'https://tonviewer.com/'}${esc(d.to)}" target="_blank" rel="noopener">Открыть в Tonviewer</a></b></div></div>` : ''}
      ${done && !d.kind ? '<button class="btn" id="b-share">Поделиться</button>' : ''}
      <button class="btn primary" id="b-home">К кошельку</button></div>`;
    const toHistory = () => { S.tab = 'history'; render('home'); refresh(); setTimeout(refresh, 12000); };
    $('#b-home').textContent = 'Готово';
    $('#b-home').onclick = toHistory;
    // сам переходит в историю, если на экране ничего не нажали
    const doneView = app.firstElementChild, auto = setTimeout(() => { if (doneView.isConnected) toHistory(); }, 5000);
    doneView.addEventListener('pointerdown', () => clearTimeout(auto));
    const share = $('#b-share');
    if (share) share.onclick = () => {
      const text = `Отправлено ${d.amount} ${d.symbol}\nКому: ${d.shown || d.to}\n${new Date().toLocaleString(numLocale())}\nStarlify Wallet`;
      if (window.NativeApp?.share) NativeApp.share(text);
      else if (navigator.share) navigator.share({ text }).catch(() => {});
      else copy(text, 'Скопировано');
    };
  } catch (e) {
    app.innerHTML = `<div class="view status"><div class="big fail">${ic('x', 36)}</div><h2>Не получилось</h2>
      <p class="muted">${esc(e.message || e)}</p><button class="btn primary" id="b-back">Назад</button></div>`;
    $('#b-back').onclick = () => render(d.kind === 'nft' ? 'nftConfirm' : d.kind === 'swap' ? 'swap' : 'confirmSend');
  }
}

const FIAT_NAMES = { UAH: 'Украинская гривна', EUR: 'Евро', PLN: 'Польский злотый', KZT: 'Казахстанский тенге', RUB: 'Российский рубль', GBP: 'Британский фунт', CHF: 'Швейцарский франк', CZK: 'Чешская крона', SEK: 'Шведская крона', NOK: 'Норвежская крона', DKK: 'Датская крона', HUF: 'Венгерский форинт', RON: 'Румынский лей', BGN: 'Болгарский лев', MDL: 'Молдавский лей', BYN: 'Белорусский рубль', GEL: 'Грузинский лари', AMD: 'Армянский драм', AZN: 'Азербайджанский манат', UZS: 'Узбекский сум', KGS: 'Киргизский сом', TRY: 'Турецкая лира', ILS: 'Израильский шекель', AED: 'Дирхам ОАЭ', INR: 'Индийская рупия', CNY: 'Китайский юань', JPY: 'Японская иена', KRW: 'Южнокорейская вона', THB: 'Тайский бат', CAD: 'Канадский доллар', AUD: 'Австралийский доллар', BRL: 'Бразильский реал' };
V.setpick = kind => {
  const stored = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const P = {
    fiat: ['Основная валюта', FC, Object.keys(FIATS).map(k => [k, k, FIAT_NAMES[k] || ''])],
    lang: ['Язык', stored('vxw-lang') || 'auto', [['auto', 'Системный', ''], ['en', 'Английский', 'English'], ['ru', 'Русский', 'Русский']]],
    theme: ['Оформление', stored('vxw-theme') || 'ny', [['auto', 'Системное', ''], ['ny', 'Новогоднее', ''], ['std', 'Тёмное', ''], ['gray', 'Серое', ''], ['light', 'Светлое', '']]]
  };
  const [title, cur, rows] = P[kind] || P.theme;
  app.innerHTML = `<div class="view pickset">${tronHeader(title)}
    ${kind === 'theme' ? '<h3 class="coin-h">Цветовая схема</h3>' : ''}
    ${kind === 'fiat' ? '<input class="pick-q" placeholder="Поиск" autocomplete="off" aria-label="Поиск">' : ''}
    <div class="coin-card">${rows.map(r => `<button type="button" class="coin-line pick" data-v="${r[0]}"><span><b>${r[1]}</b> ${r[2]}</span>${r[0] === cur ? ic('check', 20) : ''}</button>`).join('')}</div></div>`;
  $('#b-back').onclick = () => render('settings');
  const q = app.querySelector('.pick-q');
  if (q) q.oninput = () => app.querySelectorAll('[data-v]').forEach(el => el.hidden = !el.textContent.toLowerCase().includes(q.value.trim().toLowerCase()));
  app.querySelectorAll('[data-v]').forEach(el => el.onclick = () => {
    const v = el.dataset.v;
    try { if (kind === 'lang' && v === 'auto') localStorage.removeItem('vxw-lang'); else localStorage.setItem('vxw-' + kind, v); } catch (e) {}
    if (kind !== 'theme') return location.reload();
    S.theme = v === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'std') : v;
    document.documentElement.dataset.theme = S.theme; setThemeColor(); render('setpick', 'theme');
  });
};

V.setver = async () => {
  if (S.watch || !S.pub) return render('settings');
  const list = [];
  for (const v of VERSIONS) list.push([v, short(friendly((await makeWallet(v, S.pub).getAddress()).toString(false), false))]);
  app.innerHTML = `<div class="view pickset">${tronHeader('Версия кошелька')}
    <div class="coin-card">${list.map(([v, a]) => `<button type="button" class="coin-line pick" data-v="${v}"><span><b>${esc(VER_NAME[v] || v)}</b> ${esc(a)}</span>${v === S.ver ? ic('check', 20) : ''}</button>`).join('')}</div>
    <p class="muted">У каждой версии свой адрес и свой баланс. Фраза та же, деньги никуда не переводятся: можно вернуться обратно.</p></div>`;
  $('#b-back').onclick = () => render('settings');
  app.querySelectorAll('[data-v]').forEach(el => el.onclick = async () => {
    const v = el.dataset.v; if (v === S.ver) return;
    const all = readWallets(), rec = all?.list.find(x => x.id === all.active); if (!rec) return;
    const addr = await makeWallet(v, S.pub).getAddress();
    rec.ver = v; rec.raw = addr.toString(false).toLowerCase();
    writeWallets(all); location.reload();
  });
};

V.manage = () => {
  const box = document.createElement('div');
  box.innerHTML = tokensHtml(true);
  const pins = getRowPins(), off = getRowHidden();
  const rows = [...box.querySelectorAll('.item.tap')].map(el => {
    const k = rowPinKey(el.outerHTML); if (!k) return null;
    const name = el.querySelector('.mid b').cloneNode(true); name.querySelectorAll('span').forEach(x => x.remove());
    return { k, ico: el.querySelector('.ico').outerHTML, name: name.textContent.trim(), amt: el.querySelector('.right').firstChild?.textContent.trim() || '' };
  }).filter(Boolean);
  const eye = on => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/>${on ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
  const pin = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 3h8l-1 6 3 3v2h-5v7l-1 1-1-1v-7H6v-2l3-3z"/></svg>';
  const row = (r, p) => `<div class="mg-row">${r.ico}<div><b>${esc(r.name)}</b><small>${esc(r.amt)}</small></div>
    <button type="button" class="${p ? 'on' : ''}" data-pin="${esc(r.k)}" aria-label="${p ? 'Открепить' : 'Закрепить'}">${pin}</button>
    ${p ? '' : `<button type="button" class="${off.includes(r.k) ? '' : 'on'}" data-eye="${esc(r.k)}" aria-label="Показать или скрыть">${eye(!off.includes(r.k))}</button>`}</div>`;
  const top = pins.map(k => rows.find(r => r.k === k)).filter(Boolean), rest = rows.filter(r => !pins.includes(r.k));
  app.innerHTML = `<div class="view pickset">${tronHeader('Главный экран')}
    ${top.length ? `<h3 class="coin-h">Закреплённые</h3><div class="coin-card">${top.map(r => row(r, true)).join('')}</div>` : ''}
    <h3 class="coin-h">Все активы</h3><div class="coin-card">${rest.map(r => row(r, false)).join('')}</div></div>`;
  $('#b-back').onclick = () => renderHome();
  const save = (key, list) => { try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {} const y = scrollY; V.manage(); scrollTo(0, y); };
  app.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => {
    const k = b.dataset.pin;
    if (!pins.includes(k) && off.includes(k)) { try { localStorage.setItem('vxw-hidden', JSON.stringify(off.filter(x => x !== k))); } catch (e) {} }
    save('vxw-pins', pins.includes(k) ? pins.filter(x => x !== k) : [...pins, k].slice(0, 12));
  });
  app.querySelectorAll('[data-eye]').forEach(b => b.onclick = () => {
    const k = b.dataset.eye; save('vxw-hidden', off.includes(k) ? off.filter(x => x !== k) : [...off, k]);
  });
};

V.settings = () => {
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <div class="profile">${walletAvatar(loadStore(), 92)}<button type="button" class="name-pill" id="b-name"><span>${esc(walletName())}</span>${ic('edit', 18)}</button></div>
    <div class="list group">
      <button class="setting" id="b-tc"><span>Подключённые сайты</span><span class="setting-val">${tcSessions().length || ''}${ic('chev', 16)}</span></button>
      <button class="setting" id="b-wallets"><span>Кошельки</span><span class="setting-val">${esc(walletName())}${ic('chev', 16)}</span></button>
      <button class="setting" id="b-book"><span>Адресная книга</span><span class="setting-val">${contacts().length || ''}${ic('chev', 16)}</span></button>
      <button class="setting" id="b-stake"><span>Стейкинг TON (обмен на tsTON)</span>${ic('chev', 16)}</button>
      ${window.NativeApp?.bioAvailable() ? `<button class="setting" id="b-bio"><span>Вход по отпечатку</span><span class="switch ${NativeApp.bioEnabled() ? 'on' : ''}"></span></button>` : ''}
      ${window.NativeApp ? `<button class="setting" id="b-notify"><span>Уведомления о поступлениях</span><span class="switch ${NativeApp.notifyEnabled() ? 'on' : ''}"></span></button>` : ''}
      <button class="setting" id="b-pin"><span>Сменить ПИН-код</span>${ic('chev', 16)}</button>
      <button class="setting" id="b-lock"><span>Авто-блокировка</span><span class="setting-val">${lockLabel()}${ic('chev', 16)}</span></button>
      ${window.NativeApp ? '' : `<button class="setting" id="b-webbio"><span>Вход по отпечатку / Face ID</span><span class="switch ${bioEnabled() ? 'on' : ''}"></span></button>`}
      <button class="setting" id="b-hidescam"><span>Скрывать скам</span><span class="switch ${S.hideScam ? 'on' : ''}"></span></button>
      ${window.NativeApp ? '' : `<button class="setting" id="b-notify"><span>Уведомления о входящих</span><span class="switch ${notifyOn() ? 'on' : ''}"></span></button>`}
      <button class="setting" id="b-sound"><span>Звуки оплаты</span><span class="switch ${soundOn() ? 'on' : ''}"></span></button>
      <button class="setting" id="b-theme"><span>Оформление</span><span class="setting-val">${{ ny: 'Новогоднее', std: 'Тёмное', gray: 'Серое', light: 'Светлое' }[S.theme] || 'Новогоднее'}${ic('chev', 16)}</span></button>
      <button class="setting" id="b-fiat"><span>Валюта</span><span class="setting-val">${FC}${ic('chev', 16)}</span></button>
      <button class="setting" id="b-lang"><span>Язык</span><span class="setting-val">${lang() === 'en' ? 'English' : 'Русский'}${ic('chev', 16)}</span></button>
      <button class="setting" id="b-phrase"><span>Показать секретную фразу</span>${ic('chev', 16)}</button>
      <button class="setting danger" id="b-del"><span>Удалить кошелёк с устройства</span>${ic('chev', 16)}</button>
    </div>
    <p class="muted">ПИН-код спрашивается только при отправке и при показе секретной фразы. Тип кошелька: ${VER_NAME[S.ver] || S.ver}.</p>
  </div>`;
  $('#b-back').onclick = () => render('home');
  $('#b-phrase').onclick = () => render('phrase');
  $('#b-wallets').onclick = () => render('wallets');
  $('#b-pin').onclick = () => render('changepin');
  const tgu = (() => { try { return JSON.parse(new URLSearchParams(TG_INIT).get('user') || 'null'); } catch (e) { return null; } })();
  const tgName = tgu ? [tgu.first_name, tgu.last_name].filter(Boolean).join(' ') || 'Telegram' : 'Гость';
  const tgSub = tgu ? (tgu.username ? '@' + tgu.username : 'Telegram') : 'Открой кошелёк в Telegram';
  const tgPhoto = sz => tgu && tgu.photo_url && /^https:\/\//.test(tgu.photo_url)
    ? `<img src="${esc(tgu.photo_url)}" alt="" style="width:${sz}px;height:${sz}px;border-radius:50%;object-fit:cover;flex:none">`
    : `<span style="width:${sz}px;height:${sz}px;border-radius:50%;background:var(--raised);display:grid;place-items:center;font-weight:700;font-size:${Math.round(sz * .42)}px;flex:none">${esc((tgName[0] || '?').toUpperCase())}</span>`;
  const list = app.querySelector('.list.group'), view = list.parentElement;
  const page = S.setPage || '';
  const PAGES = { prof: ['Профиль', 'user', []], wal: ['Кошелёк', 'wallet', ['b-wallets', 'b-book', 'b-tc', 'b-phrase']], ntf: ['Уведомления', 'bell', ['b-notify', 'b-sound']], sec: ['Безопасность', 'shield', ['b-pin', 'b-bio', 'b-webbio', 'b-lock', 'b-hidescam']], app: ['Настройки приложения', 'settings', ['b-sound', 'b-theme', 'b-fiat', 'b-lang']] };
  const row = (id, icon, name) => `<button class="setting" id="${id}"><i class="s-ico">${ic(icon, 22)}</i><span>${name}</span></button>`;
  const card = html => { const d = document.createElement('div'); d.className = 'list group'; d.innerHTML = html; list.before(d); return d; };
  const icons = { 'b-wallets': 'layers', 'b-book': 'edit', 'b-tc': 'link', 'b-phrase': 'key', 'b-pin': 'key', 'b-bio': 'fingerprint', 'b-webbio': 'fingerprint', 'b-lock': 'clock', 'b-notify': 'bell', 'b-hidescam': 'eyeOff', 'b-sound': 'volume', 'b-theme': 'image', 'b-lang': 'globe', 'b-fiat': 'percent' };
  for (const [id, n] of Object.entries(icons)) document.getElementById(id)?.insertAdjacentHTML('afterbegin', `<i class="s-ico">${ic(n, 22)}</i>`);
  view.classList.add('prof');
  if (page) {
    const box = card('');
    for (const id of PAGES[page][2]) { const el = document.getElementById(id); if (el) box.append(el); }
    if (page === 'prof') {
      view.querySelector('.profile').innerHTML = `${tgPhoto(92)}<h2 style="margin:0">${esc(tgName)}</h2><p class="muted" style="margin:0">${esc(tgSub)}</p>`;
      box.innerHTML = `<div class="setting"><span>Имя</span><span class="setting-val">${esc(tgName)}</span></div>`
        + (tgu && tgu.username ? `<div class="setting"><span>Имя пользователя</span><span class="setting-val">@${esc(tgu.username)}</span></div>` : '')
        + (tgu && tgu.id ? `<div class="setting"><span>Telegram ID</span><span class="setting-val">${esc(String(tgu.id))}</span></div>` : '')
        + `<div class="setting"><span>Язык</span><span class="setting-val">${lang() === 'en' ? 'English' : 'Русский'}</span></div>`
        + `<div class="setting"><span>Режим</span><span class="setting-val">${tgu ? 'В Telegram' : 'В браузере'}</span></div>`;
    } else if (page === 'wal') {
      const cp = (id, name, a) => a ? `<button class="setting" id="${id}"><span>${name}</span><span class="setting-val">${esc(short(a))}${ic('copy', 16)}</span></button>` : '';
      box.insertAdjacentHTML('afterbegin', cp('b-caddr', 'Адрес TON', S.addr) + cp('b-ctrx', 'Адрес TRON', trxAddr()));
      { const a = $('#b-caddr'); if (a) a.onclick = () => copy(S.addr, 'Адрес скопирован'); const t = $('#b-ctrx'); if (t) t.onclick = () => copy(trxAddr(), 'Адрес скопирован'); }
    } else {
      view.querySelector('.profile').innerHTML = `<h2>${PAGES[page][0]}</h2>`;
      if (page === 'ntf') {
        view.classList.add('tk');
        box.querySelector('#b-notify')?.insertAdjacentHTML('afterend', '<p class="set-note">Сообщать, когда на кошелёк пришли деньги.</p>');
        box.querySelector('#b-sound')?.insertAdjacentHTML('afterend', '<p class="set-note">Звук при отправке и получении.</p>');
        box.classList.add('plain');
      }
      if (page === 'sec') {
        view.classList.add('tk');
        const part = (ids, text) => {
          const els = ids.map(id => box.querySelector('#' + id)).filter(Boolean); if (!els.length) return;
          const g = card(''); els.forEach(el => g.append(el)); g.insertAdjacentHTML('afterend', `<p class="set-note">${text}</p>`);
        };
        part(['b-pin', 'b-bio', 'b-webbio'], 'Кошелёк всегда можно разблокировать ПИН-кодом.');
        part(['b-lock'], 'Через это время без действий кошелёк заблокируется.');
        part(['b-hidescam'], 'Подозрительные токены и операции не показываются.');
        box.remove();
      }
    }
  } else {
    view.querySelector('.profile').innerHTML = '<h2>Настройки</h2>';
    view.classList.add('tk');
    const group = ids => { const box = card(''); for (const id of ids) { const el = document.getElementById(id); if (el) box.append(el); } return box; };
    const line = (id, name, icon) => `<button class="setting" id="${id}"><span>${name}</span><i class="s-ico">${ic(icon, 22)}</i></button>`;
    const link = (id, name, icon, href) => `<a class="setting" id="${id}" href="${href}" target="_blank" rel="noopener"><span>${name}</span><i class="s-ico">${ic(icon, 22)}</i></a>`;
    if (tgu) card(`<button class="setting pcard" id="pg-prof">${tgPhoto(40)}<span class="pc"><b>${esc(tgName)}</b><small>${esc(tgSub)}</small></span>${ic('chev', 16)}</button>`);
    else {
      const tp = spaySession() ? tgProfile() || { name: 'Telegram' } : null, nm = tp ? tp.name || 'Telegram' : 'Подключить Telegram';
      card(`<button class="setting pcard" id="b-tg"><span class="tg-ava sm">${tp ? esc((nm[0] || '?').toUpperCase()) : ic('send', 20)}</span><span class="pc"><b>${esc(nm)}</b><small>${tp ? esc(tp.username ? '@' + tp.username : 'Telegram подключён') : 'Профиль, подтверждения в боте и Starlify Pay'}</small></span>${ic('chev', 16)}</button>`);
      $('#b-tg').onclick = () => render('tg');
    }
    card(`<button class="setting pcard" id="b-custom">${walletAvatar(loadStore(), 40)}<span class="pc"><b>${esc(walletName())} <em>${esc(VER_NAME[S.ver] || S.ver || '')}</em></b><small>Кастомизировать</small></span>${ic('chev', 16)}</button>`);
    const g1 = group(['b-phrase']); g1.insertAdjacentHTML('beforeend', line('pg-sec', 'Безопасность', 'shield'));
    const g2 = group([]);
    g2.insertAdjacentHTML('beforeend', line('pg-ntf', 'Уведомления', 'bell') + line('pg-wal', 'Кошелёк и адреса', 'wallet')
      + (S.watch ? '' : `<button class="setting" id="b-ver"><span>Версия кошелька</span><span class="setting-val">${esc(VER_NAME[S.ver] || S.ver)}${ic('chev', 16)}</span></button>`));
    for (const id of ['b-fiat', 'b-tc', 'b-lang', 'b-theme']) { const el = document.getElementById(id); if (el) g2.append(el); }
    card(line('b-spay', 'Starlify Pay', 'layers') + link('l-help', 'Справка', 'help', 'https://starlify.xyz/help.html') + link('l-support', 'Поддержка', 'send', 'https://starlify.xyz/contact.html')
      + link('l-download', 'Скачать приложения', 'down', 'https://starlify.xyz/download.html')
      + link('l-privacy', 'Политика конфиденциальности', 'shield', 'https://starlify.xyz/privacy.html') + link('l-terms', 'Условия использования', 'file', 'https://starlify.xyz/terms.html'));
    card(line('b-locknow', 'Заблокировать', 'lock'));
    card('').append($('#b-del'));
    $('#b-del').innerHTML = `<span>Удалить кошелёк</span><i class="s-ico">${ic('x', 22)}</i>`;
    list.insertAdjacentHTML('beforebegin', `<p class="version">Версия ${APP_VER} · Starlify Wallet</p>`);
    if ($('#b-ver')) $('#b-ver').onclick = () => render('setver');
    $('#b-custom').onclick = () => render('rename', { id: readWallets().active, from: 'settings' });
  }
  list.hidden = true;
  if (!$('#b-del')) list.insertAdjacentHTML('beforeend', '<button id="b-del"></button>');
  view.querySelector('p.muted')?.remove();
  $('#b-back').innerHTML = ic('back', 22);
  $('#b-back').setAttribute('aria-label', 'Назад');
  $('#b-back').onclick = () => { if (page) { S.setPage = ''; render('settings'); } else render('home'); };
  for (const k of Object.keys(PAGES)) { const b = $('#pg-' + k); if (b) b.onclick = () => { S.setPage = k; render('settings'); scrollTo(0, 0); }; }
  if ($('#b-locknow')) $('#b-locknow').onclick = lock;
  if ($('#b-spay')) $('#b-spay').onclick = () => { S.spay = null; render('spay'); };
  if (page === 'wal') {
    const prof = view.querySelector('.profile'), has = !!loadStore()?.photo;
    prof.firstElementChild.insertAdjacentHTML('beforebegin', '<button type="button" class="ava" id="b-photo" aria-label="Выбрать фото"></button>');
    $('#b-photo').append($('#b-photo').nextElementSibling);
    $('#b-photo').onclick = pickPhoto;
    $('#b-photo').insertAdjacentHTML('afterend', `<div class="ava-tools"><button type="button" id="b-photo2">${has ? 'Сменить фото' : 'Поставить фото'}</button>${has ? '<button type="button" id="b-nophoto">Убрать</button>' : ''}</div>`);
    $('#b-photo2').onclick = pickPhoto;
    $('#b-name').onclick = () => render('rename', { id: readWallets().active, from: 'settings' });
    if (has) $('#b-nophoto').onclick = () => setPhoto('');
    mountDock('set');
  }
  if (!page) mountDock('set');
  const bio = $('#b-bio');
  if (bio) bio.onclick = () => {
    if (NativeApp.bioEnabled()) { NativeApp.bioClear(); return render('settings'); }
    pinPad({ title: 'Включить отпечаток', sub: 'Введи ПИН-код', throttle: true, noBio: true, back: () => render('settings'),
      check: async pin => {
        try { (await decryptWords(pin)).fill(''); } catch (e) { return false; }
        window.onBio = ok => { toast(ok ? 'Отпечаток включён' : 'Не получилось включить отпечаток'); render('settings'); };
        NativeApp.bioSave(pin); return true;
      } });
  };
  const nt = window.NativeApp && $('#b-notify');
  if (nt) nt.onclick = () => {
    const was = NativeApp.notifyEnabled();
    NativeApp.setNotify(was ? '' : S.raw);
    render('settings');
    toast(was ? 'Уведомления выключены' : NativeApp.notifyEnabled() ? 'Уведомления включены' : 'Не получилось включить уведомления');
  };
  $('#b-book').onclick = () => render('book');
  $('#b-lock').onclick = () => {
    const next = LOCK_OPTS[(LOCK_OPTS.indexOf(lockMin()) + 1) % LOCK_OPTS.length];
    try { localStorage.setItem('vxw-lock', String(next)); } catch (e) {}
    bumpIdle(); render('settings');
  };
  $('#b-tc').onclick = () => render('tcList');
  const webBio = $('#b-webbio'); if (webBio) webBio.onclick = async () => {
    if (bioEnabled()) { bioDisable(); toast('Вход по отпечатку выключен'); render('settings'); return; }
    if (!(await bioSupported())) { toast('Это устройство не поддерживает вход по отпечатку'); return; }
    pinPad({
      title: 'Подтверди ПИН-код', sub: 'Чтобы включить вход по отпечатку', throttle: true, back: () => render('settings'),
      check: async pin => { const r = await bioEnable(pin); if (r === true) { render('settings'); toast('Вход по отпечатку включён'); return true; } return r; }
    });
  };
  $('#b-lang').onclick = () => render('setpick', 'lang');
  if (!window.NativeApp) $('#b-notify').onclick = async () => {
    if (notifyOn()) { try { localStorage.setItem('vxw-ntf', '0'); } catch (e) {} }
    else {
      let ok = typeof Notification !== 'undefined' && Notification.permission === 'granted';
      if (!ok && typeof Notification !== 'undefined' && Notification.permission !== 'denied') { try { ok = (await Notification.requestPermission()) === 'granted'; } catch (e) {} }
      try { localStorage.setItem('vxw-ntf', '1'); } catch (e) {}
      if (!ok) toast('Системные уведомления выключены в браузере, плашка в приложении останется');
    }
    pushSync(notifyOn());
    render('settings');
  };
  $('#b-sound').onclick = () => { try { localStorage.setItem('vxw-snd', soundOn() ? '0' : '1'); } catch (e) {} if (soundOn()) chime('ok'); render('settings'); };
  $('#b-hidescam').onclick = () => { S.hideScam = !S.hideScam; try { localStorage.setItem('vxw-hidescam', S.hideScam ? '1' : '0'); } catch (e) {} lastSig = ''; render('settings'); };
  $('#b-del').onclick = () => render('reset');
  $('#b-fiat').onclick = () => render('setpick', 'fiat');
  $('#b-theme').onclick = () => render('setpick', 'theme');
  bindInstall();
};

V.book = () => {
  const l = contacts();
  app.innerHTML = `<div class="view">
    <button class="back" id="b-back">${ic('back', 16)}Назад</button>
    <h2>Адресная книга</h2>
    ${l.length ? `<div class="list">${l.map((c, i) => `<div class="item"><div class="mid"><b>${esc(c.name)}</b><small>${esc(short(c.addr))}</small></div><button class="pill" data-del="${i}">Удалить</button></div>`).join('')}</div>`
      : '<div class="empty">Пока пусто. Сохрани получателя на экране подтверждения перевода.</div>'}
    <p class="muted">Имена и адреса хранятся только на этом устройстве.</p>
  </div>`;
  $('#b-back').onclick = () => render('settings');
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const l2 = contacts(); l2.splice(+b.dataset.del, 1);
    try { localStorage.setItem('vxw-contacts', JSON.stringify(l2)); } catch (e) {}
    render('book');
  });
};

const bkKey = () => 'vxw-bk-' + ((loadStore() || {}).pub || 'x');
V.phrase = quiet => {
  let done = ''; try { done = localStorage.getItem(bkKey()) || ''; } catch (e) {}
  app.innerHTML = `<div class="view phr">
    ${tronHeader('Секретная фраза')}
    <h3>Вручную</h3>
    <p class="muted">Создайте резервную копию своего кошелька вручную, записав секретную фразу.</p>
    ${/^\d{4}-\d\d-\d\d$/.test(done) ? `<div class="phr-done"><i>${ic('check', 22)}</i><div><b>Резервная копия сделана</b><small>Последняя ${done}</small></div></div>` : ''}
    <button type="button" class="phr-row" id="b-open"><span>Показать секретную фразу</span>${ic('key', 22)}</button>
  </div>`;
  $('#b-back').onclick = () => render(S.banned ? 'banned' : 'settings');
  $('#b-open').onclick = phraseWarn;
};
// шторка «Проверка безопасности» поверх экрана фразы
function phraseWarn() {
  if (app.querySelector('.warn-back')) return;
  const el = document.createElement('div');
  el.className = 'warn-back';
  el.innerHTML = `<div class="warn-sheet" role="dialog" aria-label="Проверка безопасности">
    <button type="button" class="round" data-x aria-label="Закрыть">${ic('x', 18)}</button>
    <div class="warn-ico">!</div>
    <h2>Проверка безопасности</h2>
    <ul><li>Никогда не делитесь секретной фразой ни с кем.</li><li>Если у кого-то есть ваша секретная фраза, он сможет получить доступ к кошельку и вывести средства.</li><li>Поддержка Starlify никогда не попросит вашу секретную фразу.</li></ul>
    <label class="warn-check"><input type="checkbox" id="warn-ok"><span>Я понимаю, что передача секретной фразы может привести к <b>безвозвратной потере средств.</b></span></label>
    <button type="button" class="btn primary" id="b-show" disabled>Показать секретную фразу</button>
  </div>`;
  app.appendChild(el);
  el.onclick = e => { if (e.target === el || e.target.closest('[data-x]')) el.remove(); };
  el.querySelector('#warn-ok').onchange = e => { el.querySelector('#b-show').disabled = !e.target.checked; };
  el.querySelector('#b-show').onclick = askPhrasePin;
}
const askPhrasePin = () => pinPad({
  title: 'Введи ПИН-код', sub: 'Чтобы показать секретную фразу', throttle: true,
  back: () => render('settings'),
  check: async pin => { let w; try { w = await decryptWords(pin); } catch (e) { return false; } showPhrase(w); return true; }
});
function showPhrase(w) {
  S.view = 'phrase';
  app.innerHTML = `<div class="view seed">
    <button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button>
    <h2>Ваша секретная фраза</h2>
    <p class="muted">Запишите эти слова с их номерами и сохраните в надёжном месте. Никому их не отправляйте.</p>
    <div class="seed-words" style="grid-template-rows:repeat(${Math.ceil(w.length / 2)},auto)">${w.map((x, i) => `<div><i>${i + 1}.</i>${esc(x)}</div>`).join('')}</div>
    <button class="btn" id="b-copy">Скопировать фразу</button>
    <button class="btn primary" id="b-done">${w.length === 24 ? 'Проверить резервную копию' : 'Готово'}</button>
  </div>`;
  $('#b-done').onclick = () => { if (w.length !== 24) return $('#b-back').click(); S.newWords = w.slice(); S.backup = S.newWords; render('confirm'); };
  $('#b-back').onclick = () => render(S.banned ? 'banned' : 'settings');
  $('#b-copy').onclick = () => copySeed(w);
  clearTimeout(showPhrase.t);
  showPhrase.t = setTimeout(() => { if (S.view === 'phrase') render('settings'); }, 60000);
}

async function switchNet() {
  S.net = S.net === 'testnet' ? 'mainnet' : 'testnet';
  try { localStorage.setItem(NET, S.net); } catch (e) {}
  if (S.pub && S.ver === 'v5R1') { S.wallet = makeWallet(S.ver, S.pub); S.addrObj = await S.wallet.getAddress(); }
  if (S.addrObj) setAddr();
  S.balance = 0; S.jettons = []; S.events = []; S.loaded = false;
}

/* ---------- сеть TRON: TRX и USDT TRC20 (код сети в trx.js) ----------
   Адрес TRON считается из той же секретной фразы, что и TON (стандарт BIP44, монета 195).
   Сам адрес не секрет, поэтому хранится на устройстве; ключ появляется только на время подписи. */
Object.assign(I18N, {
  'Сеть TRON': 'TRON network', 'TRX и USDT в сети TRON (TRC20)': 'TRX and USDT on TRON (TRC20)',
  'Звуки оплаты': 'Payment sounds', 'Включить TRON': 'Enable TRON', 'Адрес TRON': 'TRON address', 'Отправлено': 'Sent', 'Операции USDT': 'USDT activity',
  'Введи ПИН-код': 'Enter PIN', 'Подтверди ПИН-кодом': 'Confirm with PIN', 'Не удалось отправить': 'Could not send',
  'Комиссия сети TRON': 'TRON network fee', 'Перевод необратим': 'The transfer is irreversible'
});
const TRON_LOGO = '<svg class="logo-ton" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="#E8123A"/><path d="M14 17l27 6-11 22zM14 17l16 9M41 23l-11 3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/></svg>';
const trxOn = () => true;

const netPills = cur => !trxOn() ? '' : `<div class="seg" style="margin:0 0 14px"><button class="pill${cur === 'ton' ? ' on' : ''}" data-net="ton">TON</button><button class="pill${cur === 'tron' ? ' on' : ''}" data-net="tron">TRON</button><button class="pill${cur === 'oth' ? ' on' : ''}" data-net="oth">Другие</button></div>`;
function bindNetPills(cur, goTon, goTron) {
  app.querySelectorAll('[data-net]').forEach(b => b.onclick = () => { if (b.dataset.net === cur) return; if (b.dataset.net === 'oth') return render('chnpick'); (b.dataset.net === 'ton' ? goTon : goTron)(); });
}
const TRXN = 'main';
const trxKey = () => 'vxw-trx-' + ((loadStore() || {}).pub || 'x');
// Фраза расшифровывается при каждом входе по ПИН-коду, отправке и т.п.: заодно считаем и запоминаем адрес TRON (он не секрет)
function trxRemember(pubHex, words) {
  walletAddrs(pubHex, words).then(ok => { if (ok && S.view === 'home') renderHome(); }).catch(() => {});
}
// считает и запоминает адреса TRON и остальных сетей (BTC, LTC, DOGE, ETH/BNB, Solana); возвращает true, если что-то добавилось
async function walletAddrs(pubHex, words) {
  if (!pubHex) return false;
  let needTrx = true, needChn = true;
  try { needTrx = !localStorage.getItem('vxw-trx-' + pubHex); needChn = !localStorage.getItem('vxw-chn-' + pubHex); } catch (e) { return false; }
  if (!needTrx && !needChn) return false;
  const copy = words.slice();
  try {
    if (needTrx) localStorage.setItem('vxw-trx-' + pubHex, await TRX.addressFromWords(copy));
    if (needChn) localStorage.setItem('vxw-chn-' + pubHex, JSON.stringify(await CHN.addresses(copy)));
    return true;
  } finally { copy.fill(''); }
}
const trxAddr = () => { try { return localStorage.getItem(trxKey()) || ''; } catch (e) { return ''; } };
const TRXS = { trx: 0n, usdt: 0n, exists: true, ok: false, err: '', hist: [] };
const TRX_RESERVE = 500000n;    // 0,5 TRX остаётся на комиссию за трафик при отправке TRX
const dt = ms => new Date(ms).toLocaleDateString(numLocale(), { day: '2-digit', month: '2-digit' });

function tronHeader(title, back) {
  return `<div class="sheet-head"><button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button><h2>${esc(title)}</h2><span></span></div>`;
}
function tronRow(logo, name, sub, right) {
  return `<div class="item"><div class="ico">${logo}</div><div class="mid"><b>${esc(name)}</b><small>${esc(sub)}</small></div><div class="right">${right}</div></div>`;
}
async function tronLoad() {
  const a = trxAddr(); if (!a) return;
  try {
    const [b, h] = await Promise.all([TRX.balances(TRXN, a), TRX.history(TRXN, a, 15).catch(() => [])]);
    if (TRXS.ok && (b.trx > TRXS.trx || b.usdt > TRXS.usdt)) chime('in');
    Object.assign(TRXS, { trx: b.trx, usdt: b.usdt, exists: b.exists, ok: true, err: '', hist: h });
  } catch (e) { TRXS.ok = false; TRXS.err = 'Не удалось загрузить баланс (' + String(e.message || e).slice(0, 60) + '). Нажми «Обновить».'; }
}

V.tron = () => {
  const addr = trxAddr();
  if (!addr || !chnAddrs()) {
    app.innerHTML = `<div class="view">${tronHeader('Сеть TRON')}
      <div class="rcv-card"><div class="ico" style="margin:0 auto 12px">${TRON_LOGO}</div>
        <p class="rcv-name">TRX и USDT в сети TRON (TRC20)</p>
        <p class="muted">Адрес TRON считается из твоей секретной фразы, ничего нового запоминать не нужно. Ключи по-прежнему только у тебя. Нужен один раз ПИН-код, чтобы показать адрес: дальше он считается сам при каждом входе.</p></div>
      <button class="btn primary" id="b-go">Открыть TRON</button></div>`;
    $('#b-back').onclick = () => render('home');
    $('#b-go').onclick = () => pinPad({
      title: 'Введи ПИН-код', sub: 'Чтобы создать адрес TRON из твоей фразы', throttle: true, back: () => render('tron'),
      check: async pin => {
        let w; try { w = await decryptWords(pin); } catch (e) { return false; }
        try { await walletAddrs((loadStore() || {}).pub, w); } finally { w.fill(''); }
        if (S.rcvAfter) { const t = S.rcvAfter; S.rcvAfter = null; render('chnrcv', t); return true; }
        render('tron'); return true;
      }
    });
    return;
  }
  const draw = () => {
    if (S.view !== 'tron') return;
    const set = (id, t) => { const el = $(id); if (el) el.innerHTML = t; };
    set('#tb-trx', TRXS.ok ? hid(TRX.fmtUnits(TRXS.trx, 6) + ' TRX') : '…');
    set('#tb-usdt', TRXS.ok ? hid(TRX.fmtUnits(TRXS.usdt, 6) + ' USDT') : '…');
    set('#trx-err', esc(TRXS.err));
    set('#trx-hist', TRXS.hist.length ? TRXS.hist.map(t => {
      const inc = t.to === addr;
      return `<div class="item"><div class="mid"><b>${inc ? 'Получено' : 'Отправлено'} USDT</b><small>${esc(short(inc ? t.from : t.to))} · ${dt(t.time)}</small></div><div class="right ${inc ? 'plus' : ''}">${inc ? '+' : '−'}${esc(TRX.fmtUnits(t.value, 6))}</div></div>`;
    }).join('') : '<div class="empty">Операций USDT пока нет</div>');
  };
  app.innerHTML = `<div class="view rcv">${tronHeader('Сеть TRON')}
    ${netPills('tron')}
    <div class="rcv-card"><div class="qr" id="qr"></div><p class="rcv-name">${esc(walletName())} · TRON</p><p class="rcv-addr">${esc(addr)}</p></div>
    <div class="rcv-actions">
      <button class="btn primary" id="b-copy">${ic('copy', 18)}<span>Копировать</span></button>
      <button class="btn" id="b-send">${ic('send', 18)}<span>Отправить</span></button>
    </div>
    <div class="list-head"><span>Активы</span><button id="b-ref">Обновить</button></div>
    ${tronRow(TRON_LOGO, 'TRX', 'Tron', '<span id="tb-trx">…</span>')}
    ${tronRow(USDT_LOGO, 'USDT', 'TRC20', '<span id="tb-usdt">…</span>')}
    <p class="err" id="trx-err"></p>
    <p class="muted">Сюда приходят только TRX и USDT в сети TRON (TRC20). Токены из других сетей на этот адрес не отправляй, они пропадут.</p>
    <div class="list-head"><span>Операции USDT</span></div>
    <div id="trx-hist"></div></div>`;
  if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(addr); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 0, scalable: true }); }
  $('#b-back').onclick = () => render('home');
  bindNetPills('tron', () => render('receive'), () => {});
  $('#b-copy').onclick = () => copy(addr, 'Адрес скопирован');
  $('#b-send').onclick = () => { S.trx = { token: 'USDT', to: '', amount: '' }; render('trxsend'); };
  const load = async () => { draw(); await tronLoad(); draw(); };
  $('#b-ref').onclick = load;
  load();
};

/* экран монеты TRX: цена, баланс, адрес, отправка и получение */
V.trxcoin = () => {
  const addr = trxAddr(); if (!addr || !chnAddrs()) return render('tron');
  const bal = () => TRXS.ok ? hid(TRX.fmtUnits(TRXS.trx, 6)) : '…';
  const tile = (tid, icon, text) => `<button type="button" class="tile" id="${tid}">${ic(icon, 20)}<span>${text}</span></button>`;
  app.innerHTML = `<div class="view coin2">${tronHeader('TRX')}
    <p class="coin-net">TRON</p>
    <div class="ico coin-ico">${TRON_LOGO}</div>
    <div id="pchart"></div>
    <h3 class="coin-h">Ваш баланс</h3>
    <div class="coin-card">
      <div class="coin-row"><div class="ico">${TRON_LOGO}</div><div><b class="coin-bal"><i id="tc-bal">${bal()}</i> <span>TRX</span></b><small>Tron</small></div></div>
      <button type="button" class="coin-row" id="c-addr"><div class="ico">${ic('copy', 18)}</div><div><b>Адрес</b><small class="coin-addr">${esc(addr)}</small></div></button>
    </div>
    <div class="tiles three">${tile('c-send', 'up', 'Отправить')}${tile('c-recv', 'down', 'Получить')}${tile('c-copy', 'copy', 'Адрес')}</div>
    <h3 class="coin-h">История транзакций</h3>
    <div id="chist"><a class="btn" href="${CH_SCAN.trc}${esc(addr)}" target="_blank" rel="noopener">Открыть в Tronscan</a></div>
    <div id="coin-info"></div>
    ${coinLinks('tron')}</div>`;
  $('#b-back').onclick = () => render('home');
  $('#c-addr').onclick = $('#c-copy').onclick = () => copy(addr, 'Адрес скопирован');
  $('#c-recv').onclick = () => render('tron');
  $('#c-send').onclick = () => { S.trx = { token: 'TRX', to: '', amount: '', from: 'coin' }; render('trxsend'); };
  priceChart($('#pchart'), 'tron');
  coinOverview($('#coin-info'), 'tron');
  coinColumns();
  tronLoad().then(() => { const el = $('#tc-bal'); if (el && S.view === 'trxcoin') el.innerHTML = bal(); });
};

V.trxsend = () => {
  const addr = trxAddr(), d = S.trx || (S.trx = { token: 'USDT', to: '', amount: '' });
  let fee = null, feeErr = '', recipientNew = false, seq = 0;
  app.innerHTML = `<div class="view sheet">${tronHeader('Отправить ' + d.token)}
    <p class="muted" style="margin:0 0 10px">${d.token === 'USDT' ? 'TRC20 · TRON' : 'TRON'}</p>
    <div class="box"><div class="box-main"><small>Адрес получателя (T…)</small><input id="to" autocomplete="off" spellcheck="false" placeholder="T…" value="${esc(d.to)}"></div><button type="button" class="pill" id="b-paste">Вставить</button></div>
    <div class="box amount"><div class="box-main"><small>Сумма</small><input id="amt" inputmode="decimal" placeholder="0" value="${esc(d.amount)}"></div><button type="button" class="pill" id="b-max">Макс</button></div>
    <p class="muted" id="avail"></p><p class="muted" id="feeline"></p><div class="err" id="err"></div>
    <button class="btn primary" id="b-next" disabled>Продолжить</button></div>`;
  const bal = () => d.token === 'USDT' ? TRXS.usdt : TRXS.trx;
  const amount = () => TRX.parseUnits($('#amt').value, 6);
  const avail = () => { const el = $('#avail'); if (el) el.textContent = TRXS.ok ? `Доступно: ${TRX.fmtUnits(bal(), 6)} ${d.token}` + (d.token === 'USDT' ? ` · TRX на комиссию: ${TRX.fmtUnits(TRXS.trx, 6)}` : '') : 'Баланс загружается…'; };
  async function check() {
    d.to = $('#to').value.trim(); d.amount = $('#amt').value.trim();
    const el = $('#err'), next = $('#b-next'), feel = $('#feeline'); el.textContent = ''; next.disabled = true; fee = null;
    const amt = amount();
    if (!d.to || !(await TRX.validAddress(d.to))) { feel.textContent = ''; if (d.to) el.textContent = 'Неверный адрес TRON'; return; }
    if (d.to === addr) { el.textContent = 'Нельзя отправить самому себе'; return; }
    if (!amt || amt <= 0n) { feel.textContent = ''; return; }
    const my = ++seq;
    feel.textContent = 'Считаю комиссию…';
    try {
      if (d.token === 'USDT') fee = await TRX.estimateUsdtFee(TRXN, addr, d.to, amt);
      else { recipientNew = !(await TRX.balances(TRXN, d.to)).exists; fee = TRX_RESERVE + (recipientNew ? 1000000n : 0n); }
    } catch (e) { if (my === seq) { feel.textContent = ''; el.textContent = 'Не удалось посчитать комиссию. Попробуй ещё раз.'; } return; }
    if (my !== seq) return;
    feel.textContent = `Комиссия сети TRON: до ${TRX.fmtUnits(fee, 6)} TRX` + (d.token === 'USDT' ? '. Если на адресе есть энергия TRON, спишется меньше' : '') + (recipientNew && d.token === 'TRX' ? ' (включая 1 TRX за активацию нового адреса)' : '');
    if (amt > bal()) el.textContent = 'Не хватает средств';
    else if (d.token === 'USDT' && TRXS.trx < fee) el.textContent = `Для отправки USDT нужно примерно ${TRX.fmtUnits(fee, 6)} TRX на комиссию. Пополни TRX на этом адресе.`;
    else if (d.token === 'TRX' && amt + fee > TRXS.trx) el.textContent = 'Не хватает TRX с учётом комиссии';
    else next.disabled = false;
    d.fee = fee; d.amountUnits = amt;
  }
  app.querySelectorAll('[data-tk]').forEach(b => b.onclick = () => { d.token = b.dataset.tk; render('trxsend'); });
  $('#b-back').onclick = () => render(d.from === 'coin' ? 'trxcoin' : 'tron');
  $('#to').oninput = check; $('#amt').oninput = check;
  mountContacts('trc');
  $('#b-paste').onclick = async () => { try { $('#to').value = (await navigator.clipboard.readText()).trim(); check(); } catch (e) { toast('Нет доступа к буферу'); } };
  $('#b-max').onclick = () => {
    const m = d.token === 'TRX' ? (TRXS.trx > TRX_RESERVE ? TRXS.trx - TRX_RESERVE : 0n) : TRXS.usdt;
    $('#amt').value = TRX.fmtUnits(m, 6); check();
  };
  $('#b-next').onclick = () => render('trxconfirm');
  avail(); tronLoad().then(() => { avail(); check(); });
  if (d.to || d.amount) check();
};

// подтверждение отправки в TRON и других сетях: тот же вид, что у TON
function cfSheet(logo, sym, rows, to, note) {
  return `<div class="view send cf cfs">
    <div class="cf-bar"><button class="round" id="b-back" aria-label="Назад">${ic('back', 20)}</button><h3>Отправить</h3><button class="round" id="b-close" aria-label="Закрыть">${ic('x', 20)}</button></div>
    <div class="cf-head"><div class="cf-logo">${logo}</div><h2 class="sub">Отправка ${esc(sym)}</h2></div>
    <div class="cf-card">
      <div class="cf-row"><span>Кошелёк</span><b>${esc(walletName())}</b></div>
      <div class="cf-to"><span>Получатель</span><b class="addr">${esc(to)}</b></div>
      ${rows.map(r => `<div class="cf-row"><span>${r[0]}</span><b>${esc(r[1])}</b></div>`).join('')}
    </div>
    <div class="note">${note}</div>
    <div class="cf-foot"><button class="btn primary" id="b-yes">Подтвердить</button></div></div>`;
}

V.trxconfirm = () => {
  const d = S.trx, addr = trxAddr();
  if (!d || !d.amountUnits) return render('trxsend');
  app.innerHTML = cfSheet(d.token === 'USDT' ? USDT_LOGO : TRON_LOGO, d.token, [
    ['Сеть', d.token === 'USDT' ? 'TRC20 · TRON' : 'TRON'],
    ['Комиссия', `≈ ${TRX.fmtUnits(d.fee, 6)} TRX`],
    ['Сумма', `${TRX.fmtUnits(d.amountUnits, 6)} ${d.token}`]
  ], d.to, 'Сверь адрес до последнего символа. Перевод необратим.');
  $('#b-close').onclick = () => { S.trx = null; render('home'); };
  $('#b-back').onclick = () => render('trxsend');
  $('#b-yes').onclick = () => pinPad({
    title: 'Подтверди ПИН-кодом', sub: `${TRX.fmtUnits(d.amountUnits, 6)} ${d.token} на ${short(d.to)}`, throttle: true, back: () => render('trxconfirm'),
    check: async pin => {
      let w; try { w = await decryptWords(pin); } catch (e) { return false; }
      let priv = 0n, result;
      try {
        priv = await TRX.derivePriv(w);
        if ((await TRX.addressOf(priv)) !== addr) throw new Error('Ключ не совпадает с адресом');
        const built = await TRX.buildTransfer({ net: TRXN, from: addr, to: d.to, token: d.token, amount: d.amountUnits, feeLimit: d.token === 'USDT' ? BigInt(Math.ceil(Math.min(Number(d.fee) * 1.25, 150e6))) : 0 });
        result = { ok: true, id: await TRX.signAndSend(TRXN, built, priv) };
      } catch (e) { result = { ok: false, msg: String(e.message || e).slice(0, 160) }; }
      finally { priv = 0n; w.fill(''); }
      S.trx = null; render('trxdone', result); return true;
    }
  });
};

V.trxdone = r => {
  if (r.ok) chime('ok');
  app.innerHTML = `<div class="view sheet">${tronHeader(r.ok ? 'Отправлено' : 'Не удалось отправить')}
    <div class="rcv-card">${r.ok ? `<p class="rcv-name">Транзакция отправлена в сеть</p><p class="rcv-addr">${esc(r.id)}</p>
      <a class="btn" href="${TRX.NETS[TRXN].scan}${esc(r.id)}" target="_blank" rel="noopener">Посмотреть в TRONSCAN</a>` : `<p class="rcv-name">Перевод не подтверждён</p><p class="muted">${esc(r.msg)}</p><p class="muted">Прежде чем пробовать снова, проверь баланс и операции: деньги могли уйти.</p>`}</div>
    <button class="btn primary" id="b-ok">Готово</button></div>`;
  $('#b-back').onclick = $('#b-ok').onclick = () => render('tron');
};


/* ---------- другие сети: приём и баланс (отправка пока только TON и TRON) ---------- */
const chnAddrs = () => { try { return JSON.parse(localStorage.getItem('vxw-chn-' + ((loadStore() || {}).pub || 'x'))); } catch (e) { return null; } };
const coinSvg = (bg, inner) => `<svg class="logo-ton" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="${bg}"/>${inner}</svg>`;
const LOGOS = {
  BTC: coinSvg('#F7931A', '<g transform="rotate(14 28 28)" fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round"><path stroke-width="5" d="M22 17h10a6 6 0 0 1 0 12H22M22 29h12.5a6.5 6.5 0 0 1 0 13H22M22 17v25"/><path stroke-width="3.5" d="M27 11.5V17M33 11.5V17M27 42v5.5M33 42v5.5"/></g>'),
  LTC: coinSvg('#345D9D', '<g fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round" stroke-width="5"><path d="M25 13 20 36h17"/><path d="M16.5 30 32 24"/></g>'),
  DOGE: coinSvg('#C2A633', '<g fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round" stroke-width="4.5"><path d="M21 15v26h6.5a13 13 0 0 0 0-26z"/><path d="M16.5 28.5h15"/></g>'),
  ETH: coinSvg('#627EEA', '<path fill="#fff" d="M28 10 40 28.5 28 35.5 16 28.5z"/><path fill="#fff" fill-opacity=".75" d="M28 38.5 40 31.5 28 46 16 31.5z"/>'),
  BNB: coinSvg('#F0B90B', '<g fill="#fff"><path d="M28 22.5l5.5 5.5-5.5 5.5-5.5-5.5z"/><path d="M28 12l6 6-3 3-3-3-3 3-3-3z"/><path d="M28 44l6-6-3-3-3 3-3-3-3 3z"/><path d="M12 28l6-6 3 3-3 3 3 3-3 3z"/><path d="M44 28l-6-6-3 3 3 3-3 3 3 3z"/></g>'),
  SOL: coinSvg('#6B3FD4', '<g fill="#fff"><path d="M20 15h23l-4.5 5.5H15.5z"/><path d="M20 25.5h23l-4.5 5.5H15.5z" transform="matrix(1 0 0 -1 0 56.5)"/><path d="M20 36h23l-4.5 5.5H15.5z"/></g>')
};
const CH_NET = { trc: { name: 'Tron', sub: 'TRC20', logo: () => TRON_LOGO }, bsc: { name: 'BNB Smart Chain', sub: 'BEP20', logo: () => LOGOS.BNB }, ton: { name: 'TON', sub: 'TON', logo: () => TON_LOGO }, sol: { name: 'Solana', sub: 'SPL', logo: () => LOGOS.SOL }, eth: { name: 'Ethereum', sub: 'ERC20', logo: () => LOGOS.ETH } };
const CH_COINS = [
  { k: 'USDT', sym: 'USDT', name: 'Tether', logo: () => USDT_LOGO, nets: ['trc', 'bsc', 'ton', 'sol', 'eth'] },
  { k: 'GRAM', sym: 'GRAM', name: 'Gram', logo: () => TON_LOGO, nets: ['ton'] },
  { k: 'TRX', sym: 'TRX', name: 'TRON', logo: () => TRON_LOGO, nets: ['trc'] },
  { k: 'BNB', sym: 'BNB', name: 'BNB', logo: () => LOGOS.BNB, nets: ['bsc'] },
  { k: 'ETH', sym: 'ETH', name: 'Ethereum', logo: () => LOGOS.ETH, nets: ['eth'] },
  { k: 'SOL', sym: 'SOL', name: 'Solana', logo: () => LOGOS.SOL, nets: ['sol'] },
  { k: 'BTC', sym: 'BTC', name: 'Bitcoin', logo: () => LOGOS.BTC, nets: ['btc'] },
  { k: 'LTC', sym: 'LTC', name: 'Litecoin', logo: () => LOGOS.LTC, nets: ['ltc'] },
  { k: 'DOGE', sym: 'DOGE', name: 'Dogecoin', logo: () => LOGOS.DOGE, nets: ['doge'] }
];
Object.assign(CH_NET, { btc: { name: 'Bitcoin', sub: 'BTC', logo: () => LOGOS.BTC }, ltc: { name: 'Litecoin', sub: 'LTC', logo: () => LOGOS.LTC }, doge: { name: 'Dogecoin', sub: 'DOGE', logo: () => LOGOS.DOGE } });
// адрес монеты в сети и адрес в обозревателе
function chnAddress(net) {
  const a = chnAddrs() || {};
  return { trc: trxAddr(), ton: S.addr, bsc: a.EVM, eth: a.EVM, sol: a.SOL, btc: a.BTC, ltc: a.LTC, doge: a.DOGE }[net] || '';
}
const CH_SCAN = { trc: 'https://tronscan.org/#/address/', bsc: 'https://bscscan.com/address/', eth: 'https://etherscan.io/address/', sol: 'https://solscan.io/account/', btc: 'https://mempool.space/address/', ltc: 'https://litecoinspace.org/address/', doge: 'https://blockchair.com/dogecoin/address/', ton: 'https://tonviewer.com/' };
// балансы (в минимальных единицах), грузятся по очереди, чтобы не упереться в лимиты узлов
const CHS = { v: {}, at: 0, loading: false };
async function chnLoad() {
  const a = chnAddrs(); if (!a || CHS.loading || Date.now() - CHS.at < 60000) return;
  CHS.loading = true;
  for (const id of ['BTC', 'LTC', 'DOGE', 'ETH', 'ETH_USDT', 'BNB', 'BSC_USDT', 'SOL', 'SOL_USDT']) {
    try { CHS.v[id] = await CHN.balance(id, a); } catch (e) { /* узел не ответил: оставляем прежнее значение */ }
    await new Promise(r => setTimeout(r, 350));
  }
  CHS.at = Date.now(); CHS.loading = false;
  paint();
}
const CH_ROWS = [['BTC', 'BTC', 'Bitcoin', 'btc'], ['LTC', 'LTC', 'Litecoin', 'ltc'], ['DOGE', 'DOGE', 'Dogecoin', 'doge'], ['ETH', 'ETH', 'Ethereum', 'eth'], ['ETH_USDT', 'USDT', 'ERC20 · Ethereum', 'eth'], ['BNB', 'BNB', 'BNB Smart Chain', 'bsc'], ['BSC_USDT', 'USDT', 'BEP20 · BNB Smart Chain', 'bsc'], ['SOL', 'SOL', 'Solana', 'sol'], ['SOL_USDT', 'USDT', 'SPL · Solana', 'sol']];
function chnRowsHtml(hideZero) {
  if (!chnAddrs()) return [];
  const out = [];
  for (const [id, sym, sub, net] of CH_ROWS) {
    const v = CHS.v[id], zero = v === undefined || v === 0n;
    if (hideZero && zero) continue;
    const logo = sym === 'USDT' ? USDT_LOGO : LOGOS[sym === 'BNB' ? 'BNB' : sym];
    const px = coinPx(sym), amt = v === undefined ? 0 : Number(v) / 10 ** CHN.DEC[id];
    const price = px ? '$' + fmt(px.p, px.p < 0.01 ? 6 : px.p < 1 ? 4 : 2) + chgHtml(px.ch) : '';
    out.push(`<div class="item tap${zero ? ' zero' : ''}" data-chn="${id}"><div class="ico">${logo}</div><div class="mid"><b>${esc(sym)}</b><small>${price ? price + ' · ' : ''}${esc(sub)}</small></div><div class="right">${v === undefined ? '…' : hid(fmtAmt(amt)) + ' ' + esc(sym)}<small>${px && v !== undefined && amt ? hid('$' + fmt(amt * px.p, 2)) : ''}</small></div></div>`);
  }
  return out;
}

/* ---------- пополнение: монета → сеть → адрес (как в CryptoBot) ---------- */
const rcvRow = (k, logo, sym, name) => `<div class="item tap" data-rc="${k}"><div class="ico">${logo}</div><div class="mid"><b>${esc(sym)}</b><small>${esc(name)}</small></div><div class="right">${ic('chev', 16)}</div></div>`;
V.receive = () => {
  app.innerHTML = `<div class="view send rcv">${tronHeader('Получить')}
    <input class="pick-q" placeholder="Поиск" autocomplete="off" aria-label="Поиск">
    <div class="list pick-list">${CH_COINS.map(c => rcvRow(c.k, c.logo(), c.sym, c.name)).join('')}</div>
    <p class="muted">Отправлять можно во всех этих сетях.</p></div>`;
  app.querySelector('.rcv .pick-q').oninput = e => { const q = e.target.value.trim().toLowerCase(); app.querySelectorAll('[data-rc]').forEach(el => el.hidden = !el.textContent.toLowerCase().includes(q)); };
  $('#b-back').onclick = () => render('home');
  app.querySelectorAll('[data-rc]').forEach(el => el.onclick = () => {
    const c = CH_COINS.find(x => x.k === el.dataset.rc);
    if (c.nets.length > 1) return render('rcvnet', c.k);
    openRcv(c.k, c.nets[0], 'receive');
  });
};
/* предупреждение при выборе монеты и сети: чужая сеть = деньги пропали */
function rcvWarn(what, net) {
  const box = document.createElement('div');
  box.className = 'rcv-warn'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div><h3>Проверьте сеть</h3><p>Отправляйте на этот адрес только <b>${esc(what)}</b> в сети <b>${esc(net)}</b>.</p><p class="muted">Другая монета или сеть: деньги могут пропасть навсегда.</p><button type="button" class="btn primary">Понятно</button></div>`;
  app.querySelector('.view')?.appendChild(box);
  box.querySelector('button').onclick = () => box.remove();
}
function openRcv(coin, net, from) {
  S.rcvFrom = from;
  if (net === 'ton') return render('receiveTon');
  render('chnrcv', coin + ':' + net);
}
V.rcvnet = coin => {
  const c = CH_COINS.find(x => x.k === coin) || CH_COINS[0];
  app.innerHTML = `<div class="view">${tronHeader('Выберите сеть')}
    <div class="list">${c.nets.map(n => rcvRow(n, CH_NET[n].logo(), CH_NET[n].name, CH_NET[n].sub)).join('')}</div></div>`;
  $('#b-back').onclick = () => render('receive');
  app.querySelectorAll('[data-rc]').forEach(el => el.onclick = () => { S.rcvCoin = c.k; openRcv(c.k, el.dataset.rc, 'rcvnet'); S.rcvNetCoin = c.k; });
};
V.chnrcv = arg => {
  const [coin, net] = String(arg).split(':'), n = CH_NET[net] || CH_NET.trc, addr = chnAddress(net);
  if (!addr) { S.rcvAfter = arg; return render('tron'); }
  const sym = coin === 'GRAM' ? 'TON' : coin;
  app.innerHTML = `<div class="view rcv">${tronHeader('Получить')}
    <div class="rcv-card"><div class="qr" id="qr"></div></div>
    <div class="rcv-card"><div style="display:flex;justify-content:space-between;gap:12px;text-align:left;color:var(--muted);font-size:14px"><span>Мой адрес</span><span>${esc(sym)} (${esc(n.sub)})</span></div>
      <button type="button" class="rcv-addr cp" id="b-addr">${esc(addr)}</button></div>
    <div class="rcv-actions"><button class="btn primary" id="b-copy">${ic('copy', 18)}<span>Копировать</span></button>${chnId(coin, net) || net === 'trc' ? `<button class="btn" id="b-sendc">${ic('up', 18)}<span>Отправить</span></button>` : ''}<a class="btn" href="${esc(CH_SCAN[net] || '#')}${esc(addr)}" target="_blank" rel="noopener">В обозревателе</a></div>
    <p class="muted">Отправляйте только ${esc(sym)} через сеть ${esc(n.sub)}, иначе монеты будут утеряны.${coin === 'USDT' ? ' Минимум пополнения: 1 USDT.' : ''}</p></div>`;
  if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(addr); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 0, scalable: true }); }
  rcvWarn(sym, n.sub);
  $('#b-back').onclick = () => render(S.rcvFrom === 'coin' ? 'chncoin' : S.rcvFrom === 'home' ? 'home' : CH_COINS.find(x => x.k === coin)?.nets.length > 1 ? 'rcvnet' : 'receive', S.rcvFrom === 'coin' ? S.coinId : coin);
  $('#b-copy').onclick = () => copy(addr, 'Адрес скопирован');
  $('#b-addr').onclick = () => copy(addr, 'Адрес скопирован');
  { const sb = $('#b-sendc'); if (sb) sb.onclick = () => { if (net === 'trc') { S.trx = { token: coin === 'TRX' ? 'TRX' : 'USDT', to: '', amount: '' }; return render('trxsend'); } S.chn = { id: chnId(coin, net), to: '', amount: '', max: false }; render('chnsend'); }; }
};
V.trxrcv = token => V.chnrcv(token + ':trc');

/* ---------- отправка в других сетях ---------- */
const chnId = (coin, net) => ({ 'BTC:btc': 'BTC', 'LTC:ltc': 'LTC', 'DOGE:doge': 'DOGE', 'ETH:eth': 'ETH', 'USDT:eth': 'ETH_USDT', 'BNB:bsc': 'BNB', 'USDT:bsc': 'BSC_USDT', 'SOL:sol': 'SOL', 'USDT:sol': 'SOL_USDT' })[coin + ':' + net] || '';
const CH_TX = { BTC: 'https://mempool.space/tx/', LTC: 'https://litecoinspace.org/tx/', DOGE: 'https://blockchair.com/dogecoin/transaction/', ETH: 'https://etherscan.io/tx/', ETH_USDT: 'https://etherscan.io/tx/', BNB: 'https://bscscan.com/tx/', BSC_USDT: 'https://bscscan.com/tx/', SOL: 'https://solscan.io/tx/' };
const chnInfo = id => CH_ROWS.find(r => r[0] === id);
const chnFmt = (v, id) => TRX.fmtUnits(v, CHN.DEC[id]);

V.chncoin = id => {
  const info = chnInfo(id); if (!info) return render('home');
  S.coinId = id;
  const [, sym, sub, net] = info, v = CHS.v[id], logo = sym === 'USDT' ? USDT_LOGO : LOGOS[sym], coin = sym === 'USDT' ? 'USDT' : sym;
  const bal = v === undefined ? '…' : hid(chnFmt(v, id));
  const tile = (tid, icon, text, off) => `<button type="button" class="tile" id="${tid}"${off ? ' disabled' : ''}>${ic(icon, 20)}<span>${text}</span></button>`;
  app.innerHTML = `<div class="view coin2">${tronHeader(sym)}
    <p class="coin-net">${esc(CH_NET[net].name)}</p>
    <div class="ico coin-ico">${logo}</div>
    <div id="pchart"></div>
    <h3 class="coin-h">Ваш баланс</h3>
    <div class="coin-card">
      <div class="coin-row"><div class="ico">${logo}</div><div><b class="coin-bal">${bal} <span>${esc(sym)}</span></b><small>${esc(sub)}</small></div></div>
      <button type="button" class="coin-row" id="c-addr"><div class="ico">${ic('copy', 18)}</div><div><b>Адрес</b><small class="coin-addr">${esc(chnAddress(net))}</small></div></button>
    </div>
    <div class="tiles${CSEND.canSwap(id) ? '' : ' three'}">${tile('c-send', 'up', 'Отправить', !CSEND.can(id))}${tile('c-recv', 'down', 'Получить')}${CSEND.canSwap(id) ? tile('c-swap', 'swap', 'Обмен') : ''}${tile('c-copy', 'copy', 'Адрес')}</div>
    <h3 class="coin-h">История транзакций</h3><div id="chist"><div class="pc-load" style="position:relative;height:120px"></div></div>
    <div id="coin-info"></div>
    ${coinLinks(CG_ID[sym])}
    ${CSEND.can(id) ? '' : '<p class="muted">Отправка этой монеты пока не готова: можно получать и смотреть баланс.</p>'}</div>`;
  coinOverview($('#coin-info'), CG_ID[sym]);
  $('#b-back').onclick = () => render('home');
  $('#c-copy').onclick = () => copy(chnAddress(net), 'Адрес скопирован');
  if ($('#c-swap')) $('#c-swap').onclick = () => { S.xs = { from: id, to: id.startsWith('SOL') ? 'ETH_USDT' : 'SOL_USDT', amount: '' }; render('xswap'); };
  $('#c-addr').onclick = () => copy(chnAddress(net), 'Адрес скопирован');
  $('#c-recv').onclick = () => { S.rcvFrom = 'coin'; render('chnrcv', coin + ':' + net); };
  $('#c-send').onclick = () => { if (!CSEND.can(id)) return toast('Отправка этой монеты пока не готова'); S.chn = { id, to: '', amount: '', max: false, from: 'coin' }; render('chnsend'); };
  priceChart($('#pchart'), CG_ID[sym]);
  (async () => {
    let list = null, err = false;
    try { list = await CSEND.history(id, chnAddress(net)); } catch (e) { err = true; }
    const el = $('#chist'); if (!el || S.view !== 'chncoin' || S.coinId !== id) return;
    const link = `<a class="btn" href="${esc(CH_SCAN[net])}${esc(chnAddress(net))}" target="_blank" rel="noopener">Открыть в обозревателе</a>`;
    if (list === null || err) { el.innerHTML = `<p class="muted">${err ? 'Не удалось загрузить операции.' : 'Историю этой сети смотри в обозревателе.'}</p>${link}`; return; }
    if (!list.length) { el.innerHTML = '<div class="empty">Операций пока нет</div>'; return; }
    el.innerHTML = '<div class="list">' + list.map(t => `<a class="item" href="${esc((CH_TX[id] || '#') + t.hash)}" target="_blank" rel="noopener"><div class="ico hist-ico">${ic(t.dir === 'in' ? 'down' : 'up', 20)}</div><div class="mid"><b>${t.dir === 'in' ? 'Получено' : 'Отправлено'}</b><small>${esc(short(t.other || ''))} · ${esc(dt(t.time))}</small></div><div class="right ${t.dir === 'in' ? 'plus' : ''}">${t.dir === 'in' ? '+' : '−'}${esc(t.amt)} ${esc(sym)}</div></a>`).join('') + '</div>';
  })();
  chnLoad().then(() => { const el = $('.coin-bal'); if (el && CHS.v[id] !== undefined && S.view === 'chncoin') el.firstChild.textContent = hid(chnFmt(CHS.v[id], id)) + ' '; });
};

V.chnpick = () => render('sendpick');

/* ---------- адресная книга: имя + адрес, по сетям, хранится только на устройстве ---------- */
const ctRead = () => { try { const l = JSON.parse(localStorage.getItem('vxw-contacts') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const ctWrite = l => { try { localStorage.setItem('vxw-contacts', JSON.stringify(l.slice(0, 80))); } catch (e) {} };
function mountContacts(net) {
  const to = $('#to'), first = to && to.closest('.box'); if (!first) return;
  const host = document.createElement('div'); host.className = 'ct'; first.after(host);
  const draw = () => {
    const all = ctRead(), mine = all.filter(c => c.net === net), cur = to.value.trim();
    const saved = mine.some(c => c.addr === cur), long = cur.length >= 20 && !$('#err')?.textContent;
    host.innerHTML = (mine.length ? `<div class="ct-list">${mine.map(c => `<span class="ct-chip"><button type="button" class="ct-pick" data-a="${esc(c.addr)}"><b>${esc(c.name)}</b><small>${esc(short(c.addr))}</small></button><button type="button" class="ct-del" data-a="${esc(c.addr)}" aria-label="Удалить">×</button></span>`).join('')}</div>` : '')
      + (long && !saved ? `<div class="ct-add"><input id="ct-name" maxlength="20" placeholder="Имя, чтобы сохранить адрес" autocomplete="off"><button type="button" class="pill" id="ct-save">Сохранить</button></div>` : '');
    host.querySelectorAll('.ct-pick').forEach(b => b.onclick = () => { to.value = b.dataset.a; to.dispatchEvent(new Event('input')); draw(); });
    host.querySelectorAll('.ct-del').forEach(b => b.onclick = () => { ctWrite(ctRead().filter(c => !(c.net === net && c.addr === b.dataset.a))); draw(); });
    const sv = host.querySelector('#ct-save');
    if (sv) sv.onclick = () => { const nm = host.querySelector('#ct-name').value.trim(); if (!nm) return toast('Введи имя'); ctWrite([{ name: nm, addr: to.value.trim(), net }, ...ctRead().filter(c => !(c.net === net && c.addr === to.value.trim()))]); toast('Адрес сохранён'); draw(); };
  };
  to.addEventListener('input', () => setTimeout(draw, 700));
  draw();
}

V.chnsend = () => {
  const d = S.chn; if (!d || !d.id) return render('chnpick');
  const id = d.id, info = chnInfo(id), sym = info[1], dec = CHN.DEC[id], addrs = chnAddrs() || {};
  let seq = 0;
  app.innerHTML = `<div class="view sheet">${tronHeader('Отправить ' + sym)}
    <p class="muted" style="margin:0 0 10px">${esc(info[2])}</p>
    <div class="box"><div class="box-main"><small>Адрес получателя</small><input id="to" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Адрес ${esc(sym)}" value="${esc(d.to)}"></div><button type="button" class="pill" id="b-paste">Вставить</button></div>
    <div class="box amount"><div class="box-main"><small>Сумма</small><input id="amt" inputmode="decimal" placeholder="0" value="${esc(d.amount)}"></div><button type="button" class="pill" id="b-max">Макс</button></div>
    <p class="muted" id="avail"></p><p class="muted" id="feeline"></p>
    <div class="spd" id="spd">${[['slow', 'Дешевле'], ['mid', 'Обычно'], ['fast', 'Быстрее']].map(([k, t]) => `<button type="button" data-k="${k}" class="${CSEND.speed === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="err" id="err"></div>
    <button class="btn primary" id="b-next" disabled>Продолжить</button></div>`;
  $('#spd').onclick = e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; CSEND.speed = k; $('#spd').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === k)); check(); };
  /* под кнопками скорости: примерное ожидание и комиссия для каждого варианта (пересчёт от текущей) */
  const SPD_M = { slow: 70n, mid: 100n, fast: 160n };
  const SPD_T = { BTC: ['~1 ч', '~30 мин', '~10 мин'], LTC: ['~15 мин', '~5 мин', '~2 мин'], DOGE: ['~10 мин', '~3 мин', '~1 мин'] };
  function spdLabels(plan) {
    const cur = SPD_M[CSEND.speed] || 100n, base = BigInt(plan.fee) * 100n / cur, t = SPD_T[id] || (id.startsWith('USDT') || id === 'ETH' || id === 'BNB' ? ['~2 мин', '~1 мин', '~20 сек'] : null);
    $('#spd').querySelectorAll('button').forEach((b, i) => {
      const k = ['slow', 'mid', 'fast'][i], f = k === CSEND.speed ? BigInt(plan.fee) : base * SPD_M[k] / 100n;
      b.innerHTML = `${['Дешевле', 'Обычно', 'Быстрее'][i]}<small>${t ? t[i] + ' · ' : ''}${esc(chnFmt(f, plan.feeId))}</small>`;
    });
  }
  const avail = () => { const el = $('#avail'); if (el) el.textContent = CHS.v[id] === undefined ? 'Баланс загружается…' : `Доступно: ${chnFmt(CHS.v[id], id)} ${sym}`; };
  async function check() {
    d.to = $('#to').value.trim(); d.amount = $('#amt').value.trim();
    const el = $('#err'), next = $('#b-next'), feel = $('#feeline'); el.textContent = ''; feel.textContent = ''; next.disabled = true; d.plan = null;
    const amt = d.max ? null : TRX.parseUnits(d.amount, dec);
    if (!d.to) return;
    if (!(await CSEND.validAddress(id, d.to))) { el.textContent = 'Неверный адрес ' + sym; return; }
    if (!d.max && (!amt || amt <= 0n)) return;
    const my = ++seq; feel.textContent = 'Считаю комиссию…';
    try {
      const plan = await CSEND.prepare(id, addrs, d.to, amt);
      if (my !== seq) return;
      d.plan = plan;
      if (d.max) $('#amt').value = chnFmt(plan.amount, id);
      feel.textContent = `Комиссия сети: ${chnFmt(plan.fee, plan.feeId)} ${chnInfo(plan.feeId)[1]}`;
      spdLabels(plan);
      next.disabled = false;
    } catch (e) { if (my === seq) { feel.textContent = ''; el.textContent = String(e.message || e).slice(0, 140); } }
  }
  $('#b-back').onclick = () => d.from === 'coin' ? render('chncoin', id) : render('chnpick');
  $('#to').oninput = check;
  $('#amt').oninput = () => { d.max = false; check(); };
  $('#b-paste').onclick = async () => { try { $('#to').value = (await navigator.clipboard.readText()).trim(); check(); } catch (e) { toast('Нет доступа к буферу'); } };
  $('#b-max').onclick = () => { d.max = true; check(); };
  $('#b-next').onclick = () => render('chnconfirm');
  avail(); chnLoad().then(() => avail());
  mountContacts(info[3]);
  if (d.to || d.amount) check();
};

V.chnconfirm = () => {
  const d = S.chn; if (!d || !d.plan) return render('chnsend');
  const p = d.plan, info = chnInfo(d.id), sym = info[1], fsym = chnInfo(p.feeId)[1];
  app.innerHTML = cfSheet(sym === 'USDT' ? USDT_LOGO : LOGOS[sym], sym, [
    ['Сеть', info[2]],
    ['Комиссия', `${chnFmt(p.fee, p.feeId)} ${fsym}`],
    ['Сумма', `${chnFmt(p.amount, d.id)} ${sym}`]
  ], p.to, 'Сверь адрес до последнего символа и проверь, что сеть та же, что у получателя. Перевод необратим.');
  $('#b-close').onclick = () => { S.chn = null; render('home'); };
  $('#b-back').onclick = () => render('chnsend');
  $('#b-yes').onclick = () => pinPad({
    title: 'Подтверди ПИН-кодом', sub: `${chnFmt(p.amount, d.id)} ${sym} на ${short(p.to)}`, throttle: true, back: () => render('chnconfirm'),
    check: async pin => {
      let w; try { w = await decryptWords(pin); } catch (e) { return false; }
      let result;
      try {
        const fresh = await CSEND.prepare(d.id, chnAddrs() || {}, p.to, d.max ? null : p.amount);   // заново: баланс и комиссия могли измениться
        result = { ok: true, id: await CSEND.send(fresh, w), coin: d.id };
      } catch (e) { result = { ok: false, msg: String(e.message || e).slice(0, 160), coin: d.id }; }
      finally { w.fill(''); }
      S.chn = null; CHS.at = 0; render('chndone', result); return true;
    }
  });
};

V.chndone = r => {
  if (r.ok) chime('ok');
  app.innerHTML = `<div class="view sheet">${tronHeader(r.ok ? 'Отправлено' : 'Не удалось отправить')}
    <div class="rcv-card">${r.ok ? `<p class="rcv-name">Транзакция отправлена в сеть</p><p class="rcv-addr">${esc(r.id)}</p>
      <a class="btn" href="${esc(CH_TX[r.coin] || '#')}${esc(r.id)}" target="_blank" rel="noopener">Посмотреть в обозревателе</a>` : `<p class="rcv-name">Перевод не подтверждён</p><p class="muted">${esc(r.msg)}</p><p class="muted">Прежде чем пробовать снова, проверь баланс и операции: деньги могли уйти.</p>`}</div>
    <button class="btn primary" id="b-ok">Готово</button></div>`;
  $('#b-back').onclick = $('#b-ok').onclick = () => render('home');
  chnLoad();
};

/* ---------- обмен между сетями (ETH, BNB, SOL и USDT на них) через LI.FI ---------- */
const XIDS = ['ETH', 'ETH_USDT', 'BNB', 'BSC_USDT', 'SOL', 'SOL_USDT'];
const XRES = { ETH: 4000000000000000n, BNB: 3000000000000000n, SOL: 10000000n };       // запас на комиссию при «Макс» с родной монеты
const xLabel = id => { const r = chnInfo(id); return r[1] + ' · ' + r[2]; };
const xTx = id => CH_TX[id] || CH_TX[id.startsWith('SOL') ? 'SOL' : 'ETH'];
const xShort = id => ({ ETH_USDT: 'USDT ETH', BSC_USDT: 'USDT BSC', SOL_USDT: 'USDT SOL' })[id] || chnInfo(id)[1];
const xLogo = id => { const r = chnInfo(id); return r[1] === 'USDT' ? USDT_LOGO : LOGOS[r[1]]; };
V.xswap = () => {
  const addrs = chnAddrs(); if (!addrs) return render('home');
  const d = S.xs || (S.xs = { from: 'ETH', to: 'SOL_USDT', amount: '' });
  if (d.from === d.to) d.to = XIDS.find(x => x !== d.from);
  const token = (id, side) => `<button type="button" class="tok" data-open="${side}"><span class="ico sm">${xLogo(id)}</span><b>${esc(xShort(id))}</b>${ic('chevDown', 16)}</button>`;
  app.innerHTML = `<div class="view swap">
    <div class="sheet-head"><button class="round" id="b-back" aria-label="Назад">${ic('back', 18)}</button><h2>Обмен между сетями</h2><span></span></div>
    <div class="swap-box">
      <div class="swap-head"><span>Отдаёшь</span><button type="button" id="b-max"></button></div>
      <div class="swap-row"><input id="amt" inputmode="decimal" placeholder="0" value="${esc(d.amount)}" aria-label="Сумма">${token(d.from, 'from')}</div>
      <div class="pct">${[25, 50, 75].map(p => `<button type="button" data-pct="${p}">${p}%</button>`).join('')}</div>
    </div>
    <button class="flip" id="b-flip" aria-label="Поменять местами">${ic('updown', 20)}</button>
    <div class="swap-box">
      <div class="swap-head"><span>Получаешь</span>${token(d.to, 'to')}</div>
      <div class="swap-row"><b id="qline" style="font-size:24px">0</b></div>
    </div>
    <p class="muted" id="qsub" style="text-align:center">Курс и мост подбирает LI.FI, подпись остаётся у тебя на устройстве.</p><div class="err" id="err"></div>
    <button class="btn primary" id="b-next" disabled>Продолжить</button></div>`;
  let seq = 0, timer = 0;
  const avail = () => { const el = $('#b-max'); if (el) el.textContent = CHS.v[d.from] === undefined ? 'Всё' : `Всё: ${fmtAmt(Number(CHS.v[d.from]) / 10 ** CHN.DEC[d.from])}`; };
  async function check() {
    d.amount = $('#amt').value.trim(); d.q = null;
    const err = $('#err'), next = $('#b-next'), ql = $('#qline'), qs = $('#qsub'); err.textContent = ''; ql.textContent = '0'; next.disabled = true;
    const amt = TRX.parseUnits(d.amount, CHN.DEC[d.from]); if (!amt || amt <= 0n) return;
    if (CHS.v[d.from] !== undefined && amt > CHS.v[d.from]) { err.textContent = 'Не хватает средств'; return; }
    const my = ++seq; qs.textContent = 'Ищу маршрут…';
    try {
      const q = await CSEND.xquote(d.from, d.to, amt, addrs, 0.005);
      if (my !== seq) return;
      d.q = q;
      ql.textContent = '≈ ' + chnFmt(q.out, d.to);
      qs.textContent = `Минимум ${chnFmt(q.min, d.to)} · комиссии ≈ $${fmt(q.fees, 2)}${q.secs ? ' · ~' + Math.max(1, Math.round(q.secs / 60)) + ' мин' : ''}${q.tool ? ' · ' + q.tool : ''}`;
      next.disabled = false;
    } catch (e) { if (my === seq) { qs.textContent = ''; err.textContent = String(e.message || e).slice(0, 140); } }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(check, 700); };
  const setAmt = v => { $('#amt').value = v; later(); };
  const part = p => { const v = CHS.v[d.from]; if (v === undefined) return toast('Баланс загружается'); const keep = XRES[d.from] || 0n; let m = v * BigInt(p) / 100n; if (p === 100 && v > keep) m = v - keep; setAmt(chnFmt(m, d.from)); };
  $('#b-back').onclick = () => render('home');
  $('#amt').oninput = later;
  $('#b-max').onclick = () => part(100);
  app.querySelectorAll('[data-pct]').forEach(b => b.onclick = () => part(+b.dataset.pct));
  app.querySelectorAll('[data-open]').forEach(btn => btn.onclick = () => {
    const side = btn.dataset.open;
    const mine = XIDS.filter(x => CHS.v[x] > 0n);
    if (side === 'from' && !mine.length) return toast('Монет для обмена пока нет');
    coinPicker((side === 'from' ? mine : XIDS.filter(x => x !== d.from)).map(x => ({ id: x, logo: xLogo(x), name: xShort(x), sub: chnInfo(x)[2], right: CHS.v[x] === undefined ? '' : fmtAmt(Number(CHS.v[x]) / 10 ** CHN.DEC[x]) })), id => {
      if (side === 'from') { d.from = id; d.amount = ''; } else d.to = id;
      render('xswap');
    }, side === 'from' ? d.from : d.to, side === 'from' ? 'Отправить' : 'Получить');
  });
  $('#b-flip').onclick = () => { [d.from, d.to] = [d.to, d.from]; d.amount = ''; render('xswap'); };
  $('#b-next').onclick = () => render('xconfirm');
  avail(); chnLoad().then(avail);
  if (d.amount) check();
  else $('#amt').focus();
};

V.xconfirm = () => {
  const d = S.xs; if (!d || !d.q) return render('xswap');
  const q = d.q, fs = chnInfo(d.from)[1], ts = chnInfo(d.to)[1];
  app.innerHTML = `<div class="view sheet">${tronHeader('Подтверди обмен')}
    <div class="rcv-card"><p class="rcv-name">${esc(chnFmt(q.amount, d.from))} ${esc(fs)}</p><p class="muted">${esc(chnInfo(d.from)[2])}</p>
      <p class="muted">на ≈ ${esc(chnFmt(q.out, d.to))} ${esc(ts)}, не меньше ${esc(chnFmt(q.min, d.to))}</p><p class="muted">${esc(chnInfo(d.to)[2])}</p>
      <p class="muted">Комиссии ≈ $${fmt(q.fees, 2)}${q.tool ? ' · ' + esc(q.tool) : ''}</p></div>
    <p class="muted">${q.from.endsWith('_USDT') && !q.from.startsWith('SOL') ? 'Перед обменом токен получит разрешение для маршрута: это отдельная транзакция с комиссией сети. ' : ''}Обмен необратим. Если курс уйдёт больше чем на 0,5%, сеть вернёт деньги или обмен не пройдёт.</p>
    <button class="btn primary" id="b-yes">Обменять</button></div>`;
  $('#b-back').onclick = () => render('xswap');
  $('#b-yes').onclick = () => pinPad({
    title: 'Подтверди ПИН-кодом', sub: `${chnFmt(q.amount, d.from)} ${fs} → ${ts}`, throttle: true, back: () => render('xconfirm'),
    check: async pin => {
      let w; try { w = await decryptWords(pin); } catch (e) { return false; }
      let result;
      try {
        const fresh = await CSEND.xquote(d.from, d.to, q.amount, chnAddrs() || {}, 0.005);      // заново: курс и подпись маршрута живут недолго
        if (fresh.min * 100n < q.min * 98n) throw new Error('Курс изменился, вернись назад и запроси маршрут ещё раз');
        result = { ok: true, id: await CSEND.xsend(fresh, w), from: d.from };
      } catch (e) { result = { ok: false, msg: String(e.message || e).slice(0, 160), from: d.from }; }
      finally { w.fill(''); }
      S.xs = null; CHS.at = 0; render('xdone', result); return true;
    }
  });
};

V.xdone = r => {
  if (!r) return render('home');
  if (r.ok) chime('ok');
  app.innerHTML = `<div class="view sheet">${tronHeader(r.ok ? 'Обмен отправлен' : 'Обмен не прошёл')}
    <div class="rcv-card">${r.ok ? `<p class="rcv-name">Транзакция отправлена в сеть</p><p class="rcv-addr">${esc(r.id)}</p><p class="muted">Между сетями монеты приходят от секунд до нескольких минут.</p>
      <a class="btn" href="${esc(xTx(r.from))}${esc(r.id)}" target="_blank" rel="noopener">Посмотреть в обозревателе</a>` : `<p class="rcv-name">Обмен не подтверждён</p><p class="muted">${esc(r.msg)}</p><p class="muted">Прежде чем пробовать снова, проверь баланс и операции: деньги могли уйти.</p>`}</div>
    <button class="btn primary" id="b-ok">Готово</button></div>`;
  $('#b-back').onclick = $('#b-ok').onclick = () => render('home');
  chnLoad();
};

/* ---------- боковая панель на компьютере: кошельки, разделы, добавление ---------- */
const WIDE = matchMedia('(min-width:960px)');
const SIDE_OFF = new Set(['welcome', 'unlock', 'banned', 'create', 'verify', 'import', 'install']);
let sideSig = '';
function sideDraw() {
  const w = readWallets();
  const show = WIDE.matches && !!S.raw && !!w && !SIDE_OFF.has(S.view) && !app.querySelector('.pin-view');
  document.body.classList.toggle('has-side', show);
  let el = document.getElementById('side');
  if (!show) { if (el) el.remove(); sideSig = ''; return; }
  const on = S.view === 'home' ? (S.tab === 'tokens' ? 'tokens' : S.tab) : S.view === 'settings' ? 'set' : /swap/.test(S.view) ? 'swap' : /send/i.test(S.view) ? 'send' : /receive|rcv/.test(S.view) ? 'recv' : '';
  const bal = rec => { try { const c = JSON.parse(localStorage.getItem('vxw-cache-' + (rec.id === w.active ? S.raw : rec.raw))); return c && c.balance != null ? (S.hide ? '••••' : fmt(c.balance, 2) + ' TON') : ''; } catch (e) { return ''; } };
  const sig = JSON.stringify([w.active, on, w.list.map(r => [r.id, r.name, !!r.photo, bal(r)])]);
  if (el && sig === sideSig) return;
  sideSig = sig;
  if (!el) { el = document.createElement('aside'); el.id = 'side'; document.body.appendChild(el); }
  const item = (k, i, n) => `<button type="button" class="side-i${on === k ? ' on' : ''}" data-go="${k}">${ic(i, 20)}<span>${n}</span></button>`;
  el.innerHTML = `<a href="./" class="side-logo"><img src="emblem-96.png" width="26" height="26" alt="">Starlify <span>Wallet</span></a>
    <div class="side-h">Кошельки</div>
    <div class="side-wallets">${w.list.map(r => `<button type="button" class="side-w${r.id === w.active ? ' on' : ''}" data-w="${esc(r.id)}">${walletAvatar(r, 32)}<span><b>${esc(r.name)}</b><small>${esc(bal(r))}</small></span></button>`).join('')}</div>
    <button type="button" class="side-i" data-add="new">${ic('plus', 20)}<span>Создать кошелёк</span></button>
    <button type="button" class="side-i" data-add="imp">${ic('key', 20)}<span>Добавить по фразе</span></button>
    <div class="side-h">Разделы</div>
    ${item('tokens', 'wallet', 'Кошелёк')}${item('send', 'up', 'Отправить')}${item('recv', 'down', 'Получить')}${item('swap', 'updown', 'Обмен')}${item('history', 'clock', 'Операции')}${item('nft', 'gem', 'NFT')}${item('set', 'settings', 'Ещё')}${window.NativeApp || TG_INIT ? '' : `<a class="side-i side-dl" href="download.html" target="_blank" rel="noopener">${ic('down', 20)}<span>Скачать приложения</span></a>`}`;
  el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { if (b.dataset.w === w.active) render('wallets'); else switchWallet(b.dataset.w); });
  el.querySelector('[data-add="new"]').onclick = async () => { S.adding = true; S.newWords = await MN.generateMnemonic(); render('create'); };
  el.querySelector('[data-add="imp"]').onclick = () => { S.adding = true; render('import'); };
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
    const k = b.dataset.go;
    if (k === 'send') { S.draft = null; S.pickKeep = null; render('sendpick'); }
    else if (k === 'recv') render('receive');
    else if (k === 'swap') { S.swap = null; render('swap'); }
    else if (k === 'set') { S.setPage = ''; render('settings'); }
    else { S.tab = k; if (S.view === 'home') renderHome(); else render('home'); }
    scrollTo(0, 0);
  });
}
new MutationObserver(sideDraw).observe(app, { childList: true, subtree: true });
WIDE.addEventListener('change', () => { sideDraw(); if (S.view === 'home') renderHome(); });

/* ---------- уведомление о входящем: плашка в приложении, системное — если разрешено и окно скрыто ---------- */
const notifyOn = () => { try { return localStorage.getItem('vxw-ntf') !== '0'; } catch (e) { return true; } };
function notifyIn(delta) {
  if (!notifyOn() || !(delta > 0)) return;
  const text = `Получено +${fmt(delta, 4)} GRAM`;
  toast(text);
  try {
    if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted')
      new Notification('Starlify Wallet', { body: text, icon: 'icon-192.png', tag: 'vxw-in' });
  } catch (e) {}
}

/* ---------- подтверждение свайпом: «проведи, чтобы отправить» (как в Tonkeeper) ----------
   Настоящая кнопка остаётся скрытой: ползунок в конце пути нажимает её, дальше всё как раньше (ПИН-код). */
const SWIPE_VIEWS = new Set(['confirmSend', 'nftConfirm', 'trxconfirm', 'chnconfirm', 'xconfirm', 'tcTx', 'payInv', 'swapconfirm']);
function swipeify(btn) {
  if (btn.dataset.sw) return; btn.dataset.sw = '1';
  const label = (btn.textContent || '').trim();
  const en = lang() === 'en';
  const txt = en ? 'Slide to confirm' : 'Проведи, чтобы ' + label.toLowerCase(), okTxt = en ? 'Confirming…' : 'Подтверждаю…';
  const tr = document.createElement('div');
  tr.className = 'swipe'; tr.setAttribute('role', 'button'); tr.tabIndex = 0;
  tr.innerHTML = `<span class="sw-f"></span><span class="sw-t">${btn.closest('.cfs') && !en ? 'Подтвердить<small>Свайп вправо</small>' : esc(txt)}</span><span class="sw-k">${ic('arrow', 22)}</span>`;
  const tt = tr.querySelector('.sw-t');
  const knob = tr.querySelector('.sw-k');
  const idle = tt.innerHTML;
  const host = btn.parentElement.classList.contains('row') ? btn.parentElement : btn;
  host.parentElement.insertBefore(tr, host);
  btn.style.display = 'none';
  const sync = () => tr.classList.toggle('off', btn.disabled);
  sync(); new MutationObserver(sync).observe(btn, { attributes: true, attributeFilter: ['disabled'] });
  let x0 = 0, dx = 0, drag = false, max = 0;
  const set = v => { dx = Math.max(0, Math.min(max, v)); knob.style.transform = `translateX(${dx}px)`; tr.style.setProperty('--p', max ? dx / max : 0); };
  const done = () => { navigator.vibrate?.(20); tr.classList.add('ok'); tt.textContent = okTxt; btn.click(); setTimeout(() => { tr.classList.remove('ok'); tt.innerHTML = idle; knob.style.transition = ''; set(0); }, 1500); };
  knob.addEventListener('pointerdown', e => {
    if (btn.disabled || tr.classList.contains('ok')) return;
    drag = true; x0 = e.clientX - dx; max = tr.clientWidth - knob.offsetWidth - 10; knob.style.transition = 'none';
    try { knob.setPointerCapture(e.pointerId); } catch (er) {}
  });
  knob.addEventListener('pointermove', e => { if (drag) set(e.clientX - x0); });
  const end = () => { if (!drag) return; drag = false; knob.style.transition = ''; if (dx >= max * 0.85) { set(max); done(); } else set(0); };
  knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
  tr.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !btn.disabled) { e.preventDefault(); max = tr.clientWidth - knob.offsetWidth - 10; set(max); done(); } });
}
new MutationObserver(() => {
  if (!SWIPE_VIEWS.has(S.view)) return;
  app.querySelectorAll('#b-go.btn.primary, #b-yes.btn.primary').forEach(b => { if (b.id === 'b-go' && S.view === 'nftSend') return; swipeify(b); });
}).observe(app, { childList: true, subtree: true });

/* ---------- звуки оплаты (синтез в браузере, файлов нет) ---------- */
let _ac = null;
const soundOn = () => { try { return localStorage.getItem('vxw-snd') !== '0'; } catch (e) { return true; } };
function chime(kind) {
  if (!soundOn()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    _ac = _ac || new AC(); if (_ac.state === 'suspended') _ac.resume();
    // отправлено: два светлых тона вверх; получено: три тона арпеджио
    const seq = kind === 'in' ? [[784, 0], [1047, 0.12], [1319, 0.24]] : [[988, 0], [1319, 0.13]];
    const t0 = _ac.currentTime + 0.02, master = _ac.createGain(); master.gain.value = 0.5; master.connect(_ac.destination);
    for (const [f, dt] of seq) for (const [mult, vol] of [[1, 0.22], [2, 0.07], [3, 0.03]]) {
      const o = _ac.createOscillator(), g = _ac.createGain(), t = t0 + dt;
      o.type = 'sine'; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.75);
    }
    if (navigator.vibrate) navigator.vibrate(kind === 'in' ? [18, 40, 18] : 22);
  } catch (e) {}
}

/* ---------- Telegram: без случайного закрытия свайпом ---------- */
function tgEvent(name, data) {
  try {
    if (window.TelegramWebviewProxy) window.TelegramWebviewProxy.postEvent(name, JSON.stringify(data || {}));
    else if (window.parent !== window) window.parent.postMessage(JSON.stringify({ eventType: name, eventData: data || {} }), '*');
  } catch (e) {}
}
if (TG_INIT) { tgEvent('web_app_ready'); tgEvent('web_app_expand'); tgEvent('web_app_setup_swipe_behavior', { allow_vertical_swipe: false }); }
addEventListener('error', e => { console.error(e.error || e.message); });
addEventListener('unhandledrejection', e => { console.error(e.reason); e.preventDefault(); });

/* ---------- start ---------- */
function setThemeColor() { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = S.theme === 'light' ? '#f4f5f7' : S.theme === 'ny' ? '#121315' : '#141415'; }
document.documentElement.dataset.theme = S.theme;
setThemeColor();
if (!TW || !MN || !window.crypto?.subtle) {
  app.innerHTML = '<div class="view"><h2>Не удалось загрузить кошелёк</h2><p class="muted">Обнови страницу. Если не помогает, открой сайт в Chrome, Safari или Firefox по адресу https://…</p></div>';
  return;
}
if (location.hostname === 'localhost') window.__vxw = { S, refresh, render, makeWallet, buildTransfer, stonSimulate, swapTokens, saveWalletRecord, decodeQR, burnCheck, burnNow, buildBurn, burnNeedsTg, actInfo, exactUnits, getSeqno, estimateFee, readWallets, switchWallet, tcParse, tcSessions, tcBuild, emulateBocFee };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
const st0 = loadStore();
const tcBoot = tcFromUrl();            // запрос подключения из универсальной ссылки (например, Fragment)
if (tcBoot) S.tcPending = tcBoot;
S.payId = payIdFrom(location.search);   // ссылка на счёт Starlify Pay
if (!st0) render('welcome');           // нет кошелька: создаст, потом покажет подключение
else if ((st0.kind === 'pin' && st0.pub) || st0.kind === 'watch') openPublic().then(() => {
  // ярлыки приложения: ?action=send / ?action=receive
  const act = new URLSearchParams(location.search).get('action');
  history.replaceState(null, '', location.pathname);
  if (S.tcPending) { render('tcConnect'); refresh(); return; }
  if (S.payId) { render('payInv'); return; }
  render(act === 'send' ? 'send' : act === 'receive' ? 'receive' : 'home'); refresh();
}).catch(() => render('unlock'));
else render('unlock');   // старый кошелёк с паролем — один раз переводим на ПИН
app.addEventListener('click', e => { const t = e.target; if (t && t.closest && t.closest('#b-export')) exportHistoryCsv(); });
startLocalizer();   // перевод интерфейса на английский, если выбран язык EN
setInterval(() => { if (S.view === 'home' && S.raw) refresh(); }, 30000);
})();
