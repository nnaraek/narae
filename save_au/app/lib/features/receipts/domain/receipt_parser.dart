import 'parsed_receipt.dart';

/// Heuristic parser for Australian supermarket receipts (Woolworths, Coles,
/// Aldi, IGA, ...). Input is the plain text produced by OCR, one visual line
/// per text line. It never throws: unknown parts are left null so the user
/// can fix them on the review screen.
class ReceiptParser {
  const ReceiptParser();

  static const _knownMerchants = <String, String>{
    'woolworths': 'Woolworths',
    'woolies': 'Woolworths',
    'coles': 'Coles',
    'aldi': 'ALDI',
    'iga': 'IGA',
    'costco': 'Costco',
    'harris farm': 'Harris Farm',
    'kmart': 'Kmart',
    'target': 'Target',
    'big w': 'Big W',
    'bunnings': 'Bunnings',
    'chemist warehouse': 'Chemist Warehouse',
    'priceline': 'Priceline',
    '7-eleven': '7-Eleven',
    'bp ': 'BP',
    'ampol': 'Ampol',
  };

  // Money at end of line: optional minus/$, optional trailing flag like "*", "A", "-".
  static final _priceAtEnd =
      RegExp(r'(-?)\$?\s?(\d{1,6}[.,]\d{2})(-?)\s*[A-Za-z*#]?\s*$');
  static final _moneyAnywhere = RegExp(r'(\d{1,6}[.,]\d{2})');
  static final _qtyAt = RegExp(
      r'^(?:qty\s*)?(\d+(?:\.\d+)?)\s*(?:@|x)\s*\$?(\d{1,6}[.,]\d{2})(?:\s*(?:ea|each))?',
      caseSensitive: false);
  static final _weighed = RegExp(
      r'^(\d+(?:\.\d+)?)\s*kg\s*(?:net)?\s*@\s*\$?(\d{1,6}[.,]\d{2})\s*(?:/|per)\s*kg',
      caseSensitive: false);
  static final _leadingQty = RegExp(r'^(\d{1,3})\s*[xX]\s+');

  static final _nonItem = RegExp(
      r'\b(sub\s?total|total|gst|tax|eftpos|visa|mastercard|amex|cash|change|'
      r'tendered|rounding|balance|card|items?\s+sold|number of items|'
      r'you saved|total saving|savings|everyday rewards|flybuys|points|'
      r'abn|tel|phone|receipt|invoice|payment|approved|purchase)\b',
      caseSensitive: false);
  static final _discountWord = RegExp(
      r'\b(saving|discount|special|member price|price drop|off|promo|reduction)\b',
      caseSensitive: false);

  static final _numericDate =
      RegExp(r'\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b');
  static const _months = {
    'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
    'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12,
  };
  static final _textDate =
      RegExp(r'\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{2,4})\b');

  ParsedReceipt parse(String rawText, {DateTime? now}) {
    final lines = rawText
        .split(RegExp(r'\r?\n'))
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty)
        .toList();

    final merchant = _merchant(lines);
    final date = _date(lines, now ?? DateTime.now());
    final total = _total(lines);
    final gst = _labelledAmount(lines, RegExp(r'\b(gst|tax)\b', caseSensitive: false));
    final subtotal =
        _labelledAmount(lines, RegExp(r'\bsub\s?total\b', caseSensitive: false));
    final items = _items(lines);

    final r = ParsedReceipt(
      merchantName: merchant,
      date: date,
      subtotal: subtotal,
      gst: gst,
      total: total,
      items: items,
      rawText: rawText,
    );
    r.confidence = _confidence(r);
    return r;
  }

  String? _merchant(List<String> lines) {
    final head = lines.take(12).join('\n').toLowerCase();
    for (final e in _knownMerchants.entries) {
      if (head.contains(e.key)) return e.value;
    }
    final whole = lines.join('\n').toLowerCase();
    for (final e in _knownMerchants.entries) {
      if (whole.contains(e.key)) return e.value;
    }
    for (final l in lines.take(5)) {
      if (RegExp(r'[A-Za-z]{3,}').hasMatch(l) && !_priceAtEnd.hasMatch(l)) return l;
    }
    return null;
  }

  DateTime? _date(List<String> lines, DateTime now) {
    for (final l in lines) {
      final m = _numericDate.firstMatch(l);
      if (m != null) {
        final d = int.parse(m.group(1)!);
        final mo = int.parse(m.group(2)!);
        var y = int.parse(m.group(3)!);
        if (y < 100) y += 2000;
        final dt = _valid(y, mo, d, now);
        if (dt != null) return dt; // Australia: day first
      }
      final t = _textDate.firstMatch(l);
      if (t != null) {
        final mo = _months[t.group(2)!.toLowerCase()];
        if (mo != null) {
          var y = int.parse(t.group(3)!);
          if (y < 100) y += 2000;
          final dt = _valid(y, mo, int.parse(t.group(1)!), now);
          if (dt != null) return dt;
        }
      }
    }
    return null;
  }

  DateTime? _valid(int y, int m, int d, DateTime now) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    final dt = DateTime(y, m, d);
    if (dt.month != m) return null; // e.g. 31 Feb rolled over
    if (dt.isAfter(now.add(const Duration(days: 1)))) return null;
    if (y < 2000) return null;
    return dt;
  }

  double? _total(List<String> lines) {
    final totalRe = RegExp(
        r'^(?:grand\s+)?total\b|^balance\s+due|^amount\s+due|^total\s+due',
        caseSensitive: false);
    double? found;
    for (final l in lines) {
      if (RegExp(r'sub\s?total', caseSensitive: false).hasMatch(l)) continue;
      if (totalRe.hasMatch(l) && !RegExp(r'saving|saved', caseSensitive: false).hasMatch(l)) {
        final v = _amountIn(l);
        if (v != null) found = v; // last TOTAL line wins
      }
    }
    return found;
  }

  double? _labelledAmount(List<String> lines, RegExp label) {
    for (final l in lines) {
      if (label.hasMatch(l)) {
        final v = _amountIn(l);
        if (v != null) return v;
      }
    }
    return null;
  }

  double? _amountIn(String line) {
    final all = _moneyAnywhere.allMatches(line).toList();
    if (all.isEmpty) return null;
    return _num(all.last.group(1)!);
  }

  List<ParsedReceiptItem> _items(List<String> lines) {
    final items = <ParsedReceiptItem>[];
    var started = false;
    for (final l in lines) {
      // Stop at totals block.
      if (RegExp(r'^(sub\s?total|total|balance due)\b', caseSensitive: false).hasMatch(l) &&
          items.isNotEmpty) {
        break;
      }

      // "2 @ $1.50 ea" / "0.532 kg NET @ $9.00/kg" refine previous item.
      final w = _weighed.firstMatch(l);
      if (w != null && items.isNotEmpty) {
        items.last
          ..quantity = double.parse(w.group(1)!)
          ..unitPrice = _num(w.group(2)!);
        continue;
      }
      final q = _qtyAt.firstMatch(l);
      if (q != null && items.isNotEmpty && !_priceAtEnd.hasMatch(l.replaceFirst(q.group(0)!, ''))) {
        items.last
          ..quantity = double.parse(q.group(1)!)
          ..unitPrice = _num(q.group(2)!);
        continue;
      }

      final pm = _priceAtEnd.firstMatch(l);
      if (pm == null) continue;
      final negative = pm.group(1) == '-' || pm.group(3) == '-';
      final amount = _num(pm.group(2)!);
      var name = l.substring(0, pm.start).trim();

      // Discount line attaches to the previous item.
      if ((negative || _discountWord.hasMatch(name)) && !_nonItem.hasMatch(name.replaceAll(_discountWord, ''))) {
        if (items.isNotEmpty) items.last.discount += amount;
        continue;
      }
      if (_nonItem.hasMatch(name) || name.isEmpty) continue;
      if (RegExp(r'^[\d\W]+$').hasMatch(name)) continue; // no letters
      if (!started && RegExp(r'\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}').hasMatch(name)) continue;

      var qty = 1.0;
      final lq = _leadingQty.firstMatch(name);
      if (lq != null) {
        qty = double.parse(lq.group(1)!);
        name = name.substring(lq.end).trim();
      }
      started = true;
      items.add(ParsedReceiptItem(
        name: name,
        quantity: qty,
        unitPrice: qty > 0 ? _round(amount / qty) : null,
        lineTotal: amount,
        confidence: 0.85,
      ));
    }
    return items;
  }

  double _confidence(ParsedReceipt r) {
    var c = 0.0;
    if (r.merchantName != null) c += 0.15;
    if (r.date != null) c += 0.15;
    if (r.total != null) c += 0.2;
    if (r.items.isNotEmpty) c += 0.1;
    if (r.totalsMatch) c += 0.4;
    return c > 1 ? 1 : c;
  }

  static double _num(String s) => double.parse(s.replaceAll(',', '.'));
  static double _round(double v) => (v * 1000).roundToDouble() / 1000;
}
