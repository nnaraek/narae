import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../data/receipt_providers.dart';
import '../data/receipt_repository.dart';
import '../domain/parsed_receipt.dart';

class ReceiptReviewArgs {
  ReceiptReviewArgs({required this.file, required this.parsed, required this.isPdf, this.householdId});
  final File file;
  final ParsedReceipt parsed;
  final bool isPdf;
  final String? householdId; // null = personal workspace
}

/// User confirms/corrects OCR output. Nothing is uploaded until "Save".
class ReceiptReviewPage extends ConsumerStatefulWidget {
  const ReceiptReviewPage({super.key, required this.args});
  final ReceiptReviewArgs args;
  @override
  ConsumerState<ReceiptReviewPage> createState() => _ReceiptReviewPageState();
}

class _ReceiptReviewPageState extends ConsumerState<ReceiptReviewPage> {
  late final ParsedReceipt r = widget.args.parsed;
  late final _merchant = TextEditingController(text: r.merchantName ?? '');
  late final _total = TextEditingController(text: r.total?.toStringAsFixed(2) ?? '');
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _merchant.dispose();
    _total.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: r.date ?? now,
      firstDate: DateTime(2000),
      lastDate: now,
    );
    if (d != null) setState(() => r.date = d);
  }

  void _sync() {
    r.merchantName = _merchant.text.trim().isEmpty ? null : _merchant.text.trim();
    r.total = double.tryParse(_total.text.trim());
  }

  String? _validate() {
    _sync();
    if (r.merchantName == null) return 'Enter the store name.';
    if (r.date == null) return 'Choose the receipt date.';
    if (r.total == null || r.total! < 0) return 'Enter a valid total.';
    if (r.items.any((i) => i.name.trim().isEmpty || i.lineTotal < 0 || i.discount < 0 || i.quantity <= 0)) {
      return 'Every item needs a name, quantity above 0 and a non-negative price.';
    }
    return null;
  }

  Future<void> _save() async {
    final problem = _validate();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final repo = ref.read(receiptRepositoryProvider);
    try {
      final ticket = await repo.uploadReceiptFile(widget.args.file, householdId: widget.args.householdId);
      await repo.confirm(ticket.receiptId, r);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Receipt saved')));
      context.go('/receipts/scan');
    } on DuplicateReceiptException {
      setState(() => _error = 'You already uploaded this receipt.');
    } catch (e) {
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final money = NumberFormat.simpleCurrency(name: 'AUD');
    final mismatch = r.items.isNotEmpty && r.total != null && !r.totalsMatch;
    return Scaffold(
      appBar: AppBar(title: const Text('Check receipt')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (widget.args.isPdf)
            const Card(child: ListTile(leading: Icon(Icons.info_outline),
                title: Text('PDF text is not read yet. Enter the details below.'))),
          TextField(controller: _merchant, decoration: const InputDecoration(labelText: 'Store')),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(r.date == null ? 'Choose date' : DateFormat('d MMM yyyy').format(r.date!)),
            leading: const Icon(Icons.event),
            trailing: const Icon(Icons.edit_calendar),
            onTap: _pickDate,
          ),
          TextField(
            controller: _total,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(labelText: 'Total (AUD)', prefixText: '\$ '),
            onChanged: (_) => setState(_sync),
          ),
          const SizedBox(height: 16),
          Row(children: [
            Text('Items', style: Theme.of(context).textTheme.titleMedium),
            const Spacer(),
            TextButton.icon(
              onPressed: () => setState(() => r.items.add(ParsedReceiptItem(name: '', lineTotal: 0))),
              icon: const Icon(Icons.add),
              label: const Text('Add item'),
            ),
          ]),
          for (var i = 0; i < r.items.length; i++)
            _ItemRow(
              key: ObjectKey(r.items[i]),
              item: r.items[i],
              onChanged: () => setState(() {}),
              onDelete: () => setState(() => r.items.removeAt(i)),
            ),
          const SizedBox(height: 8),
          if (r.items.isNotEmpty)
            Text('Items add up to ${money.format(r.itemsNetSum)}',
                style: TextStyle(color: mismatch ? Theme.of(context).colorScheme.error : null)),
          if (mismatch)
            Text('This differs from the total. Check prices and quantities.',
                style: TextStyle(color: Theme.of(context).colorScheme.error)),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _saving ? null : _save,
            child: _saving
                ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Text('Save receipt'),
          ),
        ],
      ),
    );
  }
}

class _ItemRow extends StatelessWidget {
  const _ItemRow({super.key, required this.item, required this.onChanged, required this.onDelete});
  final ParsedReceiptItem item;
  final VoidCallback onChanged;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          flex: 5,
          child: TextFormField(
            initialValue: item.name,
            decoration: const InputDecoration(labelText: 'Item', isDense: true),
            onChanged: (v) => item.name = v,
          ),
        ),
        const SizedBox(width: 8),
        SizedBox(
          width: 48,
          child: TextFormField(
            initialValue: _fmt(item.quantity),
            decoration: const InputDecoration(labelText: 'Qty', isDense: true),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (v) {
              item.quantity = double.tryParse(v) ?? 0;
              onChanged();
            },
          ),
        ),
        const SizedBox(width: 8),
        SizedBox(
          width: 72,
          child: TextFormField(
            initialValue: item.lineTotal.toStringAsFixed(2),
            decoration: const InputDecoration(labelText: 'Price', isDense: true),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (v) {
              item.lineTotal = double.tryParse(v) ?? 0;
              if (item.quantity > 0) item.unitPrice = item.lineTotal / item.quantity;
              onChanged();
            },
          ),
        ),
        IconButton(onPressed: onDelete, icon: const Icon(Icons.delete_outline)),
      ]),
    );
  }

  static String _fmt(double v) => v == v.roundToDouble() ? v.toInt().toString() : v.toString();
}
