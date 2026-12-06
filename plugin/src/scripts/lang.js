// Translations for the theme's scripts (#44): window.auroraT(text, ...values) gives a text of
// the theme in Unraid's language. The texts come from window.auroraLang (include/lang-js.php,
// loaded before this file when Unraid's language has a translation file); without one, or for
// a text that has no translation, the English text is used as it stands in the script.
(function () {
  'use strict';
  if (window.auroraT) return;

  /**
   * Translates one text and puts the values in place of "{0}", "{1}", ... A text the theme has
   * no translation for is looked up in Unraid's own language pack (its _() function), which
   * knows common words such as "Start" or "Cancel"; only texts without placeholders, since
   * Unraid's lookup drops punctuation.
   */
  window.auroraT = function (text) {
    const texts = window.auroraLang || {};
    let out = Object.prototype.hasOwnProperty.call(texts, text) ? texts[text] : null;
    if (out === null) {
      out = text;
      if (window.auroraLang && text.indexOf('{') < 0 && typeof window._ === 'function') {
        try {
          const known = window._(text);
          if (typeof known === 'string' && known) out = known;
        } catch (error) { /* not Unraid's _() */ }
      }
    }
    // All values in one pass, so a value that itself holds "{1}" (a file name) is left alone.
    const values = Array.prototype.slice.call(arguments, 1);
    return out.replace(/\{(\d+)\}/g, function (mark, index) { return index < values.length ? String(values[index]) : mark; });
  };
})();
