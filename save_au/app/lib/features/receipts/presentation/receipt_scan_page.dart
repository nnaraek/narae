import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../data/receipt_providers.dart';
import '../domain/parsed_receipt.dart';
import 'receipt_review_page.dart';

/// Single-receipt flow: pick -> OCR on device -> review. Batch upload reuses
/// the same steps per file (next task).
class ReceiptScanPage extends ConsumerStatefulWidget {
  const ReceiptScanPage({super.key});
  @override
  ConsumerState<ReceiptScanPage> createState() => _ReceiptScanPageState();
}

class _ReceiptScanPageState extends ConsumerState<ReceiptScanPage> {
  bool _busy = false;
  String? _error;

  Future<void> _handle(File file, {required bool isPdf}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      var parsed = ParsedReceipt();
      if (!isPdf) {
        final text = await ref.read(ocrServiceProvider).recognize(file);
        parsed = ref.read(receiptParserProvider).parse(text);
      }
      if (!mounted) return;
      context.push('/receipts/review', extra: ReceiptReviewArgs(file: file, parsed: parsed, isPdf: isPdf));
    } catch (e) {
      setState(() => _error = 'Could not read this receipt: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickImage(ImageSource source) async {
    final x = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 70);
    if (x != null) await _handle(File(x.path), isPdf: false);
  }

  Future<void> _pickPdf() async {
    final r = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['pdf']);
    final path = r?.files.single.path;
    if (path != null) await _handle(File(path), isPdf: true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Add receipt')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: _busy
            ? const Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                CircularProgressIndicator(),
                SizedBox(height: 16),
                Text('Reading receipt…'),
              ]))
            : Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  FilledButton.icon(
                    onPressed: () => _pickImage(ImageSource.camera),
                    icon: const Icon(Icons.photo_camera),
                    label: const Text('Take a photo'),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: () => _pickImage(ImageSource.gallery),
                    icon: const Icon(Icons.photo_library),
                    label: const Text('Choose from gallery'),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: _pickPdf,
                    icon: const Icon(Icons.picture_as_pdf),
                    label: const Text('Upload PDF (enter details manually)'),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                  ],
                ],
              ),
      ),
    );
  }
}
