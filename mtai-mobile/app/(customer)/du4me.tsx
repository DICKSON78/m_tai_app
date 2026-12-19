import { appAlert } from '../../src/utils/dialog';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import api from '../../src/api/client';
import Header from '../../src/components/Header';
import Card from '../../src/components/Card';
import LoadingScreen from '../../src/components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';

type Du4me = { id:number; title:string; description?:string|null; status:string; attachment_path?:string|null };

export default function Du4meScreen() {
  const [items, setItems] = useState<Du4me[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/personal/du4me');
      setItems(res.data?.data || []);
    } catch (e:any) {
      // ignore; show empty
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!title.trim()) { appAlert('Missing title', 'Enter what you want us to buy.'); return; }
    setSaving(true);
    try {
      await api.post('/personal/du4me', { title: title.trim(), description: description.trim() || undefined });
      setTitle(''); setDescription('');
      await load();
      appAlert('Request sent', 'Your Du4Me request was created.');
    } catch (e:any) {
      appAlert('Failed', e?.response?.data?.message || 'Could not create request.');
    } finally { setSaving(false); }
  };

  const confirm = async (id:number) => {
    try { await api.post(`/personal/du4me/${id}/confirm`); await load(); }
    catch (e:any) { appAlert('Failed', e?.response?.data?.message || 'Could not confirm.'); }
  };
  const cancel = async (id:number) => {
    try { await api.post(`/personal/du4me/${id}/cancel`); await load(); }
    catch (e:any) { appAlert('Failed', e?.response?.data?.message || 'Could not cancel.'); }
  };

  if (loading) return <LoadingScreen />;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Du4Me" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
        <Card style={styles.card}>
          <Text style={styles.title}>Buy for me request</Text>
          <Text style={styles.hint}>Request closes only after you confirm receipt. Attachment upload is available on web (review-only).</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="What should we buy?" placeholderTextColor={COLORS.textMuted} />
          <TextInput style={[styles.input,{minHeight:70}]} value={description} onChangeText={setDescription} placeholder="Details (size, brand, quantity)" placeholderTextColor={COLORS.textMuted} multiline />
          <TouchableOpacity style={[styles.btn, saving && {opacity:0.6}]} onPress={submit} disabled={saving}>
            <Text style={styles.btnText}>{saving ? 'Submitting...' : 'Submit Request'}</Text>
          </TouchableOpacity>
        </Card>

        {items.map((r) => (
          <Card key={r.id} style={styles.card}>
            <View style={styles.row}><Text style={styles.itemTitle}>{r.title}</Text><Text style={styles.status}>{r.status}</Text></View>
            {r.description ? <Text style={styles.desc}>{r.description}</Text> : null}
            {r.status !== 'confirmed' && r.status !== 'cancelled' ? (
              <View style={styles.actions}>
                <TouchableOpacity style={styles.btnSmall} onPress={() => confirm(r.id)}><Text style={styles.btnText}>Confirm Received</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.btnSmall, styles.btnOutline]} onPress={() => cancel(r.id)}><Text style={styles.btnOutlineText}>Cancel</Text></TouchableOpacity>
              </View>
            ) : <Text style={styles.hint}>{r.status === 'confirmed' ? 'Closed on receiver confirmation.' : 'Cancelled.'}</Text>}
          </Card>
        ))}
        {items.length === 0 && <Text style={styles.hint}>No Du4Me requests yet.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:COLORS.background},
  content:{padding:SPACING.md,paddingBottom:SPACING.xxl},
  card:{marginBottom:SPACING.md},
  title:{fontSize:FONTS.size.lg,fontFamily:FONTS.bold,color:COLORS.text,marginBottom:4},
  hint:{fontSize:FONTS.size.sm,color:COLORS.textLight,marginBottom:SPACING.sm},
  input:{borderWidth:1,borderColor:COLORS.border,borderRadius:RADIUS.md,paddingHorizontal:SPACING.sm,paddingVertical:10,color:COLORS.text,marginBottom:SPACING.sm,backgroundColor:'#fff'},
  btn:{backgroundColor:COLORS.primary,paddingVertical:12,borderRadius:RADIUS.md,alignItems:'center'},
  btnText:{color:'#fff',fontFamily:FONTS.bold},
  row:{flexDirection:'row',justifyContent:'space-between',gap:8},
  itemTitle:{fontSize:FONTS.size.md,fontFamily:FONTS.semibold,color:COLORS.text,flex:1},
  status:{fontSize:FONTS.size.xs,color:COLORS.textLight,textTransform:'capitalize'},
  desc:{fontSize:FONTS.size.sm,color:COLORS.textLight,marginTop:4},
  actions:{flexDirection:'row',gap:8,marginTop:SPACING.sm},
  btnSmall:{flex:1,backgroundColor:COLORS.primary,paddingVertical:10,borderRadius:RADIUS.md,alignItems:'center'},
  btnOutline:{backgroundColor:'transparent',borderWidth:1,borderColor:COLORS.border},
  btnOutlineText:{color:COLORS.text,fontFamily:FONTS.semibold},
});
