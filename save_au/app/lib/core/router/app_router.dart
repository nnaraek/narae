import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../features/receipts/domain/parsed_receipt.dart';
import '../../features/receipts/presentation/receipt_review_page.dart';
import '../../features/receipts/presentation/receipt_scan_page.dart';

/// Auth guard, onboarding and bottom navigation are Foundation tasks (next step).
final appRouter = GoRouter(
  initialLocation: '/receipts/scan',
  routes: [
    GoRoute(
      path: '/receipts/scan',
      builder: (_, __) => const ReceiptScanPage(),
    ),
    GoRoute(
      path: '/receipts/review',
      builder: (context, state) {
        final extra = state.extra;
        if (extra is! ReceiptReviewArgs) {
          return const Scaffold(body: Center(child: Text('No receipt to review')));
        }
        return ReceiptReviewPage(args: extra);
      },
    ),
  ],
);
