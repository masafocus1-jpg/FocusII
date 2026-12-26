// «Фокус»: мирный режим Pixel Combats 2 с ботом-помощником.
//
//   /start          включить помощника (каждый игрок включает себе сам)
//   фокус вопрос    спросить
//   /stop           выключить
//
// Ответ появляется вверху экрана у того, кто спросил.
// Код выполняется у всех игроков, но изменения применяет только хозяин комнаты.
import { Color } from 'pixel_combats/basic';
import { log } from 'pixel_combats/debug';
import { Chat, Players, Teams, Timers, Spawns, Ui, contextedProperties } from 'pixel_combats/room';
import { readQuestion, reply } from './brain.js';

// --- настройки ---
const ANSWER_SECONDS = 20;   // сколько секунд ответ висит на экране
const MESSAGE_LENGTH = 140;  // длина сообщения в чате (работает с версии игры 1.806)

// --- имена ---
const ACTIVE = 'FocusActive';    // свойство игрока: включён ли помощник
const HIDE_TIMER = 'FocusHide';  // таймер игрока: убрать ответ с экрана

// --- тексты ---
const TEXT_JOIN = 'Напиши в чат /start, чтобы включить помощника Фокус';
const TEXT_STARTED = 'Фокус включён! Пиши: фокус и вопрос. Что он умеет: фокус помощь';
const TEXT_LISTEN = 'Фокус слушает: напиши фокус и вопрос';
const TEXT_STOPPED = 'Фокус выключен. Включить снова: /start';
const TEXT_NOT_STARTED = 'Сначала напиши в чат /start';

// --- команда и появление на карте ---
Teams.Add('Blue', 'Игроки', new Color(0, 0, 1, 0));
Teams.Get('Blue').Spawns.SpawnPointsGroups.Add(1);
Spawns.GetContext().RespawnTime.Value = 3;

Teams.OnRequestJoinTeam.Add(function (player, team) {
	team.Add(player);
});
Teams.OnPlayerChangeTeam.Add(function (player) {
	if (player.Team) player.Spawns.Spawn();
});

// --- общая подсказка для тех, кто ещё не включил помощника ---
Ui.GetContext().Hint.Value = TEXT_JOIN;

// длинные вопросы: этой настройки нет в старых версиях игры
const roomSettings = contextedProperties.GetContext();
if (roomSettings.ChatMaxLength !== undefined) roomSettings.ChatMaxLength.Value = MESSAGE_LENGTH;

// --- чат ---
Chat.OnMessage.Add(function (message) {
	try {
		if (!message.Text || message.Sender === 0) return; // 0 — сообщение сервера
		const player = Players.GetByRoomId(message.Sender);
		if (!player) return;
		onMessage(player, message.Text.trim());
	} catch (e) {
		log.Err('Фокус, чат: ' + e);
	}
});

function onMessage(player, text) {
	const command = text.toLowerCase();
	const active = player.Properties.Get(ACTIVE);

	if (command === '/start' || command === '/старт') {
		active.Value = true;
		show(player, TEXT_STARTED);
		return;
	}
	if (command === '/stop' || command === '/стоп') {
		active.Value = false;
		show(player, TEXT_STOPPED);
		return;
	}

	const question = readQuestion(text);
	if (question === null) return; // обычное сообщение, не для Фокуса
	if (active.Value !== true) {
		show(player, TEXT_NOT_STARTED);
		return;
	}

	const names = [];
	for (const other of Players.All) names.push(other.NickName);
	show(player, 'Фокус: ' + reply(question, player.NickName, names));
}

function show(player, text) {
	player.Ui.Hint.Value = text;
	Timers.GetContext(player).Get(HIDE_TIMER).Restart(ANSWER_SECONDS);
}

// --- убираем ответ с экрана, когда вышло время ---
Timers.OnPlayerTimer.Add(function (timer) {
	try {
		if (timer.Id !== HIDE_TIMER) return;
		const player = timer.Player;
		if (!player || !Players.GetByRoomId(player.IdInRoom)) return; // игрок уже вышел
		if (player.Properties.Get(ACTIVE).Value === true) player.Ui.Hint.Value = TEXT_LISTEN;
		else player.Ui.Hint.Reset(); // снова общая подсказка комнаты
	} catch (e) {
		log.Err('Фокус, таймер: ' + e);
	}
});
