import os
import logging

from telegram import (
    Update,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
    WebAppInfo,
)
from telegram.ext import (
    Application,
    CommandHandler,
    CallbackQueryHandler,
    MessageHandler,
    ContextTypes,
    filters,
)

BOT_TOKEN = os.environ["BOT_TOKEN"]
CHANNEL_ID = os.environ["CHANNEL_ID"]  # Например: @dv_kubiki или -1001234567890
CHANNEL_URL = os.environ["CHANNEL_URL"]  # Ссылка на канал для подписки
WEBAPP_URL = os.environ.get(
    "WEBAPP_URL",
    "https://rmerkulovv-creator.github.io/kubiki-newyear/"
)

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger(__name__)

WELCOME_TEXT = (
    "Привет! 🎄\n\n"
    "Поздравляю с наступающим Новым годом!\n"
    "Я сделал эту игру в преддверии праздника, чтобы добавить "
    "немного новогоднего настроения и веселья.\n\n"
    "Заглядывай в игру, проходи задания и попробуй попасть "
    "в общий рейтинг! ❄️"
)

def subscription_keyboard():
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("📢 Подписаться на канал", url=CHANNEL_URL)],
        [InlineKeyboardButton("🔄 Проверить подписку", callback_data="check_subscription")],
    ])

def app_keyboard():
    return InlineKeyboardMarkup([
        [InlineKeyboardButton(
            "🎮 Запустить мини-приложение",
            web_app=WebAppInfo(url=WEBAPP_URL),
        )]
    ])

def main_menu_keyboard():
    return ReplyKeyboardMarkup(
        [[KeyboardButton("🎮 Начать игру")]],
        resize_keyboard=True,
        is_persistent=True,
    )

async def is_subscribed(context: ContextTypes.DEFAULT_TYPE, user_id: int) -> bool:
    try:
        member = await context.bot.get_chat_member(
            chat_id=CHANNEL_ID,
            user_id=user_id,
        )
        return member.status in ("creator", "administrator", "member") or (
            member.status == "restricted" and getattr(member, "is_member", False)
        )
    except Exception:
        logger.exception("Не удалось проверить подписку. Проверь CHANNEL_ID и права бота.")
        return False

async def send_subscription_prompt(update: Update):
    text = (
        "Привет! 👋 Чтобы открыть новогоднюю игру, сначала подпишись "
        "на канал колледжа, а затем нажми «Проверить подписку» 🎄"
    )
    if update.message:
        await update.message.reply_text(text, reply_markup=subscription_keyboard())
    elif update.callback_query:
        await update.callback_query.edit_message_text(
            text,
            reply_markup=subscription_keyboard(),
        )

async def send_welcome(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.message:
        await update.message.reply_text(
            WELCOME_TEXT,
            reply_markup=main_menu_keyboard(),
        )
        await update.message.reply_text(
            "Готов? Нажимай на кнопку ниже! 👇",
            reply_markup=app_keyboard(),
        )
    elif update.callback_query:
        await update.callback_query.message.reply_text(
            WELCOME_TEXT,
            reply_markup=main_menu_keyboard(),
        )
        await update.callback_query.message.reply_text(
            "Готов? Нажимай на кнопку ниже! 👇",
            reply_markup=app_keyboard(),
        )

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    user = update.effective_user
    if await is_subscribed(context, user.id):
        await send_welcome(update, context)
    else:
        await send_subscription_prompt(update)

async def check_subscription(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    user = query.from_user

    if await is_subscribed(context, user.id):
        await query.answer("Подписка подтверждена!")
        await query.edit_message_text("✅ Подписка подтверждена!")
        await send_welcome(update, context)
    else:
        await query.answer(
            "Пока не вижу подписку. Подпишись на канал и попробуй ещё раз.",
            show_alert=True,
        )

async def start_game(update: Update, context: ContextTypes.DEFAULT_TYPE):
    user = update.effective_user
    if not await is_subscribed(context, user.id):
        await send_subscription_prompt(update)
        return
    await update.message.reply_text(
        "Нажми, чтобы открыть игру 👇",
        reply_markup=app_keyboard(),
    )

async def handle_text(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.message and update.message.text == "🎮 Начать игру":
        await start_game(update, context)

def main():
    if not CHANNEL_ID or not CHANNEL_URL:
        raise RuntimeError("Нужно задать CHANNEL_ID и CHANNEL_URL в переменных Render.")

    app = Application.builder().token(BOT_TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CallbackQueryHandler(check_subscription, pattern="^check_subscription$"))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_text))

    logger.info("Бот запущен.")
    app.run_polling(allowed_updates=Update.ALL_TYPES)

if __name__ == "__main__":
    main()
