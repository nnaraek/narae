import 'package:save_au/features/receipts/domain/receipt_parser.dart';
import 'package:flutter_test/flutter_test.dart';

const parser = ReceiptParser();
final now = DateTime(2026, 11, 30);

void main() {
  test('Woolworths-style receipt with discount and quantity', () {
    const text = '''
WOOLWORTHS
Broadway NSW 2007
ABN 88 000 014 675
Fri 28/11/2026 10:42
Woolworths Full Cream Milk 2L   3.80
Free Range Eggs 12pk   6.50
2 @ \$1.50 ea
Sourdough Loaf   5.00
Member Price Saving   -1.00
Bananas   2.61
0.532 kg NET @ \$4.90/kg
SUBTOTAL   16.91
TOTAL   16.91
GST included in total   0.62
EFTPOS   16.91
''';
    final r = parser.parse(text, now: now);
    expect(r.merchantName, 'Woolworths');
    expect(r.date, DateTime(2026, 11, 28));
    expect(r.total, 16.91);
    expect(r.gst, 0.62);
    expect(r.subtotal, 16.91);
    expect(r.items.map((i) => i.name),
        ['Woolworths Full Cream Milk 2L', 'Free Range Eggs 12pk', 'Sourdough Loaf', 'Bananas']);
    final eggs = r.items[1];
    expect(eggs.quantity, 2);
    expect(eggs.unitPrice, 1.5);
    expect(r.items[2].discount, 1.0);
    expect(r.items[2].net, 4.0);
    expect(r.items[2].quantity, 1);
    expect(r.items[3].quantity, 0.532);
    expect(r.items[3].unitPrice, 4.9);
    expect(r.totalsMatch, isTrue);
    expect(r.needsReview, isFalse);
  });

  test('Aldi style: trailing tax flag letters and leading "2 x"', () {
    const text = '''
ALDI Stores
28.11.26
2 x Fresh Milk 1L  3.58 A
Bread Rolls 6pk  1.99 B
TOTAL  5.57
''';
    final r = parser.parse(text, now: now);
    expect(r.merchantName, 'ALDI');
    expect(r.date, DateTime(2026, 11, 28));
    expect(r.items.length, 2);
    expect(r.items[0].name, 'Fresh Milk 1L');
    expect(r.items[0].quantity, 2);
    expect(r.items[0].unitPrice, 1.79);
    expect(r.totalsMatch, isTrue);
  });

  test('textual date and unknown merchant fall back sensibly', () {
    const text = '''
Joe's Corner Store
30 Nov 2026
Chips 3.20
TOTAL 3.20
''';
    final r = parser.parse(text, now: now);
    expect(r.merchantName, "Joe's Corner Store");
    expect(r.date, DateTime(2026, 11, 30));
    expect(r.total, 3.20);
  });

  test('mismatching totals require review; never throws on garbage', () {
    final r = parser.parse('Coles\n01/11/2026\nTea 4.00\nTOTAL 9.99', now: now);
    expect(r.totalsMatch, isFalse);
    expect(r.needsReview, isTrue);
    expect(parser.parse('', now: now).needsReview, isTrue);
    expect(parser.parse('!!! ??? 12', now: now).items, isEmpty);
  });

  test('future and impossible dates are rejected', () {
    expect(parser.parse('Coles\n31/02/2026\nTOTAL 1.00', now: now).date, isNull);
    expect(parser.parse('Coles\n01/01/2030\nTOTAL 1.00', now: now).date, isNull);
  });
}
