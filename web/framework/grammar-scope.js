/* Cumulative grammar scope.
 *
 * A course is a ceiling, not an isolated textbook. Its grammar view contains
 * every recorded item at or below the course's target CEFR level, once each.
 * Collection ("...-all") books and focus editions only reshuffle books that
 * are already in the list, so they must never inflate counts or create a
 * second copy of a topic. This module is dependency-free and shared by the
 * language module documents and tests.
 */
(function (root) {
  'use strict';
  var LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  /* Author-assigned project levels for the bundled graded grammar books. The
   * first matching CEFR token in an explicit level/stage wins; this table is
   * the fallback for publishers' names such as JLPT N5 or "入门". */
  var BOOK_LEVELS = {
    ja: { 'ja-starter': 'A1', 'ja-foundation': 'A2', 'ja-practical': 'B1', 'ja-all': 'B1',
      'ja-grammar-n5': 'A1', 'ja-grammar-n4': 'A2', 'ja-grammar-talk': 'A2', 'ja-grammar-reading': 'B1' },
    de: { 'de-a1': 'A1', 'de-alltag': 'A2', 'de-b1': 'B1' },
    fr: { 'fr-starter': 'A1', 'fr-foundation': 'A2', 'fr-practical': 'B1', 'fr-all': 'B1' },
    es: { 'es-starter': 'A1', 'es-foundation': 'A2', 'es-practical': 'B1', 'es-all': 'B1' },
    ko: { 'ko-starter': 'A1', 'ko-foundation': 'A2', 'ko-practical': 'B2', 'ko-all': 'B2' }
  };
  var BOOK_LABELS = { ja: '日语', de: '德语', fr: '法语', es: '西语', ko: '韩语', en: '英语' };
  function level(value) {
    var hit = String(value || '').toUpperCase().match(/\b(A1|A2|B1|B2|C1|C2)\b/);
    return hit ? hit[1] : '';
  }
  function rank(value) { return LEVELS.indexOf(level(value)) + 1; }
  function scopeId(lang, courseOrId) {
    var id = courseOrId && typeof courseOrId === 'object' ? courseOrId.id : courseOrId;
    return 'grammar-scope-' + lang + '-' + id;
  }
  function bookLevel(lang, book) {
    var table = BOOK_LEVELS[lang] || {};
    return level(book && book.level) || table[book && book.id] || level(book && book.stage);
  }
  /* A complete collection is an alternate navigation of graded books, never a
   * separate set of lessons. Focus editions share ids with the graded books. */
  function isCollection(lang, book) {
    var id = String(book && book.id || '');
    return !!(book && (book.aggregate || book.collection || book.id === lang + '-all'));
  }
  function span(a, b) { return a === b ? a : a + '–' + b; }
  function build(lang, rawBooks, course) {
    if (!course) return null;
    var raw = Array.isArray(rawBooks) ? rawBooks : [];
    var target = level(course.aiLevel || course.level) || 'A1';
    var targetRank = rank(target);
    var topics = [], seen = Object.create(null), includedBooks = [];
    var recordedMaxRank = 0, includedMaxRank = 0, highestBook = '';
    raw.forEach(function (book) {
      var r = rank(bookLevel(lang, book));
      if (!r || isCollection(lang, book)) return;
      if (r > recordedMaxRank) { recordedMaxRank = r; highestBook = book.name || book.id; }
      if (r > targetRank) return;
      var fresh = [];
      (book.topics || []).forEach(function (topic) {
        if (!topic || topic.id == null) return;
        var id = String(topic.id), tr = rank(topic.level);
        if (seen[id] || (tr && tr > targetRank)) return;
        seen[id] = true; fresh.push(topic); topics.push(topic);
      });
      if (fresh.length) {
        if (r > includedMaxRank) includedMaxRank = r;
        includedBooks.push({ id: book.id, name: book.name || book.id, level: LEVELS[r - 1], count: fresh.length });
      }
    });
    var topRank = includedMaxRank || targetRank;
    var top = LEVELS[topRank - 1] || target;
    var limited = targetRank > recordedMaxRank && recordedMaxRank > 0;
    var recordedTop = limited ? LEVELS[recordedMaxRank - 1] : top;
    var labels = includedBooks.map(function (b) { return b.name; }).join('、');
    var summary = '按当前课程目标 ' + target + ' 累积显示已收录的语法：共 ' + topics.length + ' 条，来自 ' + includedBooks.length + ' 本适用教材（' + labels + '），已按知识点去重。';
    var notice = '';
    if (limited) {
      notice = '你选择的课程目标是 ' + target + '，当前' + (BOOK_LABELS[lang] || '') + '资源已收录的语法最高到 ' + recordedTop + '。已展示全部已收录的 ' + span('A1', recordedTop) + ' 累积内容；' + target + ' 高阶语法尚未收录，不会用不存在的教材或超纲内容顶替。';
      summary += ' ' + notice;
    } else if (targetRank > 0) {
      summary += ' 已包含目标 ' + target + ' 及以下的前置与复习内容；高于 ' + target + ' 的语法已自动排除。';
    }
    var scope = {
      id: scopeId(lang, course), virtual: true, scope: true, courseId: course.id,
      name: course.name + ' · 累积语法', stage: '累积 ' + span('A1', top) + ' · 目标 ' + target,
      desc: summary, level: target, targetLevel: target, topics: topics,
      includedBooks: includedBooks, recordedLevel: recordedTop, highestRecordedBook: highestBook,
      higherUnavailable: limited, notice: limited ? notice : '', summary: summary,
      coverageText: includedBooks.map(function (b) { return b.name + '（' + b.level + ' · ' + b.count + ' 条）'; }).join('；')
    };
    return scope;
  }
  /* Friendly, honest coverage text for any course, including English whose
   * comprehensive A1 question bank is served directly by the legacy page. */
  function summaryText(lang, course, rawBooks) {
    var s = build(lang, rawBooks, course);
    return s ? s.summary : '';
  }
  var api = { LEVELS: LEVELS, BOOK_LEVELS: BOOK_LEVELS, level: level, rank: rank, scopeId: scopeId,
    bookLevel: bookLevel, isCollection: isCollection, build: build, summaryText: summaryText };
  root.DSGrammarScope = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
