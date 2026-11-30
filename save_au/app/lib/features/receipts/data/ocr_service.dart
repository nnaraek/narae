import 'dart:io';

import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

abstract class OcrService {
  /// Returns recognised text, one visual line per text line.
  Future<String> recognize(File image);
  void dispose();
}

/// On-device OCR (no image leaves the phone until the user confirms upload).
/// ML Kit does not read PDFs; PDFs go to manual entry / server OCR (later).
class MlKitOcrService implements OcrService {
  final _recognizer = TextRecognizer(script: TextRecognitionScript.latin);

  @override
  Future<String> recognize(File image) async {
    final result = await _recognizer.processImage(InputImage.fromFile(image));
    // Join by line (not block) so "name ..... price" stays on one row.
    return result.blocks
        .expand((b) => b.lines)
        .map((l) => l.text)
        .join('\n');
  }

  @override
  void dispose() => _recognizer.close();
}
