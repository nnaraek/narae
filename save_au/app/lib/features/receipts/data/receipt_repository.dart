import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:mime/mime.dart';
import 'package:path/path.dart' as p;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../domain/parsed_receipt.dart';

class DuplicateReceiptException implements Exception {
  @override
  String toString() => 'This receipt was already uploaded.';
}

class UploadTicket {
  UploadTicket(this.receiptId, this.path, this.token);
  final String receiptId;
  final String path;
  final String token;
}

/// Talks to the `receipt-upload` and `receipt-confirm` Edge Functions.
/// Authorisation is always re-checked server-side; the app only sends the JWT.
class ReceiptRepository {
  ReceiptRepository(this._client);
  final SupabaseClient _client;

  static const allowedMime = {'image/jpeg', 'image/png', 'application/pdf'};
  static const maxBytes = 10 * 1024 * 1024;

  Future<UploadTicket> uploadReceiptFile(File file, {String? householdId}) async {
    final bytes = await file.readAsBytes();
    final mime = lookupMimeType(file.path, headerBytes: bytes.take(12).toList());
    if (mime == null || !allowedMime.contains(mime)) {
      throw ArgumentError('Unsupported file type: $mime');
    }
    if (bytes.length > maxBytes) throw ArgumentError('File is larger than 10 MB.');

    final res = await _client.functions.invoke('receipt-upload', body: {
      'household_id': householdId,
      'file_name': p.basename(file.path),
      'mime_type': mime,
      'file_size': bytes.length,
      'image_hash': sha256.convert(bytes).toString(),
    });
    if (res.status == 409) throw DuplicateReceiptException();
    if (res.status >= 400) throw Exception('Upload registration failed (${res.status}).');

    final data = res.data as Map<String, dynamic>;
    final ticket = UploadTicket(
        data['receipt_id'] as String, data['upload_path'] as String, data['upload_token'] as String);
    await _client.storage.from('receipts').uploadBinaryToSignedUrl(
          ticket.path,
          ticket.token,
          Uint8List.fromList(bytes),
          FileOptions(contentType: mime),
        );
    return ticket;
  }

  /// Saves the user-reviewed result. Returns the receipt id.
  Future<String> confirm(String receiptId, ParsedReceipt receipt) async {
    final res = await _client.functions.invoke('receipt-confirm',
        body: {'receipt_id': receiptId, ...receipt.toJson()});
    if (res.status >= 400) throw Exception('Could not save receipt (${res.status}).');
    return receiptId;
  }
}
