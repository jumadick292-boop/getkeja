import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/property_classification_selector.dart';

class _Adapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final data = {'listingIntents':[{'key':'rent','label':'Rent'}],'marketCategories':[{'key':'residential','label':'Residential','description':'x'}],'propertyTypes':[{'key':'bedsitter','label':'Bedsitter','category':'residential'}],'audiences':[{'key':'general','label':'General'}]};
    return ResponseBody.fromString(jsonEncode({'success':true,'data':data}),200,headers:{Headers.contentTypeHeader:['application/json']});
  }
  @override
  void close({bool force=false}) {}
}
void main(){
  testWidgets('debug',(t) async {
    final dio=Dio()..httpClientAdapter=_Adapter()..options.baseUrl='https://api.test';
    final repo=PropertyRepositoryImpl(PropertyRemoteDataSource(dio));
    final c=ProviderContainer(overrides:[propertyRepositoryProvider.overrideWithValue(repo)]);
    addTearDown(c.dispose);
    final data=await c.read(classificationProvider.future);
    print('categories: ${data.categories.length} types: ${data.types.length}');
    await t.pumpWidget(UncontrolledProviderScope(container:c,child:MaterialApp(home:Scaffold(body:PropertyClassificationSelector(value:const PropertyClassification(),onChanged:(_){})))));
    await t.pumpAndSettle();
    print('dropdowns: ${find.byType(DropdownButtonFormField<String>).evaluate().length}');
    await t.tap(find.byType(DropdownButtonFormField<String>).at(1));
    await t.pumpAndSettle();
    print('Residential found: ${find.text('Residential').evaluate().length}');
  });
}
