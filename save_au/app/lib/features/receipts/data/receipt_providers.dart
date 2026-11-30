import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../domain/receipt_parser.dart';
import 'ocr_service.dart';
import 'receipt_repository.dart';

final ocrServiceProvider = Provider<OcrService>((ref) {
  final s = MlKitOcrService();
  ref.onDispose(s.dispose);
  return s;
});

final receiptParserProvider = Provider((_) => const ReceiptParser());

final receiptRepositoryProvider =
    Provider((_) => ReceiptRepository(Supabase.instance.client));
