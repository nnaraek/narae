import 'package:flutter/material.dart';

import 'core/router/app_router.dart';
import 'core/theme/app_theme.dart';

class SaveAuApp extends StatelessWidget {
  const SaveAuApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp.router(
        title: 'SAVE AU',
        theme: AppTheme.light(),
        darkTheme: AppTheme.dark(),
        routerConfig: appRouter,
      );
}
