/// Result of parsing OCR text. Pure Dart: no Flutter imports, so it is unit-testable.
///
/// Money convention (matches DB): [ParsedReceiptItem.lineTotal] is the gross
/// amount before [ParsedReceiptItem.discount]; net = lineTotal - discount.
class ParsedReceiptItem {
  ParsedReceiptItem({
    required this.name,
    this.quantity = 1,
    this.unitPrice,
    required this.lineTotal,
    this.discount = 0,
    this.confidence = 0.8,
  });

  String name;
  double quantity;
  double? unitPrice;
  double lineTotal;
  double discount;
  double confidence;

  double get net => lineTotal - discount;

  Map<String, dynamic> toJson() => {
        'item_name_raw': name,
        'quantity': quantity,
        'unit_price': unitPrice,
        'line_total': lineTotal,
        'discount_amount': discount,
        'confidence_score': confidence,
      };
}

class ParsedReceipt {
  ParsedReceipt({
    this.merchantName,
    this.date,
    this.subtotal,
    this.gst,
    this.total,
    List<ParsedReceiptItem>? items,
    this.confidence = 0,
    this.rawText = '',
  }) : items = items ?? [];

  String? merchantName;
  DateTime? date;
  double? subtotal;
  double? gst;
  double? total;
  List<ParsedReceiptItem> items;
  double confidence;
  String rawText;

  double get itemsNetSum =>
      _round2(items.fold(0.0, (s, i) => s + i.net));

  /// True when the items add up to the receipt total (within 5 cents).
  bool get totalsMatch =>
      total != null && items.isNotEmpty && (itemsNetSum - total!).abs() <= 0.05;

  /// Receipts should go to `needs_review` unless everything is consistent.
  bool get needsReview =>
      merchantName == null || date == null || total == null || !totalsMatch || confidence < 0.9;

  Map<String, dynamic> toJson() => {
        'merchant_name': merchantName,
        'receipt_date': date == null ? null : _fmtDate(date!),
        'subtotal': subtotal,
        'gst': gst,
        'total': total,
        'confidence_score': confidence,
        'items': items.map((i) => i.toJson()).toList(),
      };
}

double _round2(double v) => (v * 100).roundToDouble() / 100;
String _fmtDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
