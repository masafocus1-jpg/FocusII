// Как Фокус находит ответ. Это обычный код, а не нейросеть:
// 1) пример по математике, 2) ответы из answers.js, 3) встроенные команды.
import { ANSWERS } from './answers.js';

const UNKNOWN = 'Пока не знаю ответа. Напиши: фокус помощь';

// Возвращает вопрос, если сообщение начинается со слова «фокус», иначе null.
export function readQuestion(text) {
	const lower = text.toLowerCase();
	if (lower.indexOf('фокус') !== 0) return null;
	const rest = text.slice('фокус'.length);
	if (/^[а-яёa-z]/i.test(rest)) return null; // «фокусник» — другое слово
	return rest.replace(/^[\s,:;.!]+/, '').replace(/^[—–-]\s+/, '').trim();
}

export function reply(question, nick, names) {
	if (!question) return 'Напиши вопрос после слова «фокус», например: фокус 12*8';
	const name = nick || 'игрок';
	return fromMath(question) || fromAnswers(question, name) || fromCommands(question, name, names) || UNKNOWN;
}

// ---------- ответы из answers.js ----------

function normalize(text) {
	return String(text).toLowerCase().replace(/ё/g, 'е');
}

function toWords(text) {
	return normalize(text).split(/[^a-zа-я0-9]+/).filter(Boolean);
}

// pattern со звёздочкой на конце совпадает с любым окончанием
function hasWord(words, pattern) {
	const isPrefix = pattern.charAt(pattern.length - 1) === '*';
	const stem = isPrefix ? pattern.slice(0, -1) : pattern;
	for (const word of words) {
		if (isPrefix ? word.indexOf(stem) === 0 : word === stem) return true;
	}
	return false;
}

function fromAnswers(question, nick) {
	const words = toWords(question);
	let best = null;
	let bestLength = 0; // чем длиннее совпавшая фраза, тем точнее ответ
	for (const entry of ANSWERS) {
		for (const phrase of entry.ask) {
			const parts = normalize(phrase).split(/\s+/).filter(Boolean);
			if (!parts.every(function (part) { return hasWord(words, part); })) continue;
			if (phrase.length > bestLength) {
				best = entry;
				bestLength = phrase.length;
			}
		}
	}
	if (!best) return '';
	return pick(best.say).replace(/\{nick\}/g, function () { return nick; });
}

// ---------- встроенные команды ----------

function fromCommands(question, nick, names) {
	const words = toWords(question);
	const has = function (pattern) { return hasWord(words, pattern); };

	if (has('монет*')) return pick(['Орёл!', 'Решка!']);
	if (has('кубик*')) return 'На кубике выпало ' + randomInt(1, 6);

	const range = /от\s+(-?\d+)\s+до\s+(-?\d+)/.exec(normalize(question));
	if (range || (has('числ*') && (has('случайн*') || has('загадай') || has('любое')))) {
		const a = range ? Number(range[1]) : 1;
		const b = range ? Number(range[2]) : 100;
		return 'Выпало число ' + randomInt(Math.min(a, b), Math.max(a, b));
	}

	if (has('да') && has('или') && has('нет')) return pick(['Да!', 'Нет!', 'Скорее да.', 'Скорее нет.']);

	if (has('сколько') && (has('игрок*') || has('нас') || has('человек') || has('людей'))) {
		return 'Игроков в комнате: ' + names.length;
	}
	if (has('кто') && (has('комнате') || has('тут') || has('здесь') || has('играет') || has('онлайн'))) {
		const shown = names.slice(0, 5).join(', ');
		return 'Сейчас тут: ' + shown + (names.length > 5 ? ' и ещё ' + (names.length - 5) : '');
	}
	if ((has('мой') && has('ник')) || (has('меня') && has('зовут'))) return 'Твой ник: ' + nick;

	return '';
}

// ---------- математика: + - * / и скобки ----------

function fromMath(question) {
	const expression = question
		.toLowerCase()
		.replace(/^(сколько будет|посчитай|реши|вычисли|чему равно|сколько)\s*/, '')
		.replace(/[=?!.\s]+$/, '')
		// действия словами: «5 умножить на 6»
		.replace(/\s*плюс\s*/g, '+')
		.replace(/\s*минус\s*/g, '-')
		.replace(/\s*(умножить|помножить)( на)?\s*/g, '*')
		.replace(/\s*(разделить|поделить|делить)( на)?\s*/g, '/');
	// только цифры и знаки, и хотя бы одно действие между числами
	if (!/^[\d\s.,+\-*\/×÷:()хx]+$/.test(expression)) return '';
	if (!/[\d)]\s*[+\-*\/×÷:хx]/.test(expression)) return '';
	try {
		return expression + ' = ' + formatNumber(calculate(expression));
	} catch (e) {
		if (e.message === 'zero') return 'На ноль делить нельзя.';
		return 'Не получилось посчитать. Пример: фокус (2+3)*4';
	}
}

// Свой разбор выражения, чтобы не выполнять текст из чата как код.
function calculate(source) {
	const s = source
		.replace(/\s+/g, '')
		.replace(/,/g, '.')
		.replace(/[×хx]/g, '*')
		.replace(/[÷:]/g, '/');
	let i = 0;

	function sum() {
		let value = product();
		while (s[i] === '+' || s[i] === '-') {
			const operator = s[i++];
			const next = product();
			value = operator === '+' ? value + next : value - next;
		}
		return value;
	}

	function product() {
		let value = factor();
		while (s[i] === '*' || s[i] === '/') {
			const operator = s[i++];
			const next = factor();
			if (operator === '/' && next === 0) throw new Error('zero');
			value = operator === '*' ? value * next : value / next;
		}
		return value;
	}

	function factor() {
		if (s[i] === '-') { i++; return -factor(); }
		if (s[i] === '+') { i++; return factor(); }
		if (s[i] === '(') {
			i++;
			const value = sum();
			if (s[i++] !== ')') throw new Error('bracket');
			return value;
		}
		const match = /^\d+(\.\d+)?/.exec(s.slice(i));
		if (!match) throw new Error('number');
		i += match[0].length;
		return Number(match[0]);
	}

	const result = sum();
	if (i !== s.length || !isFinite(result)) throw new Error('syntax');
	return result;
}

function formatNumber(value) {
	const rounded = Math.abs(value) < 1e9 ? Math.round(value * 1e6) / 1e6 : value;
	return String(rounded === 0 ? 0 : rounded).replace('.', ',');
}

// ---------- мелочи ----------

function randomInt(from, to) {
	return from + Math.floor(Math.random() * (to - from + 1));
}

function pick(value) {
	return Array.isArray(value) ? value[Math.floor(Math.random() * value.length)] : value;
}
