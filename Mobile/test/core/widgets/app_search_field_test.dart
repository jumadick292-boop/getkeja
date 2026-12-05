import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

void main() {
  testWidgets('shared search field submits and clears through its callback', (
    tester,
  ) async {
    final controller = TextEditingController();
    final submitted = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => AppSearchField(
              controller: controller,
              onSubmit: () => submitted.add(controller.text),
              onChanged: (_) => setState(() {}),
              suffixIcon: controller.text.isNotEmpty
                  ? const Icon(Icons.close)
                  : null,
              clearTooltip: 'Clear search',
              onClear: () {
                controller.clear();
                setState(() {});
                submitted.add('');
              },
            ),
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField), 'Westlands');
    await tester.pump();
    await tester.testTextInput.receiveAction(TextInputAction.search);
    expect(submitted, ['Westlands']);
    await tester.tap(find.byTooltip('Clear search'));
    expect(controller.text, isEmpty);
    expect(submitted.last, isEmpty);
    controller.dispose();
  });
}
