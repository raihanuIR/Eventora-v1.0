import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { LiveQuestion, Poll } from '@eventora/shared';
import { useEngage } from '../hooks/useEngage';
import { api } from '../lib/api';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';
import { Badge, Button, Card, ErrorText, Input } from './ui';

/** Live polls and Q&A for one event. Attendees vote and ask; the organizer also opens/closes polls and moderates. */
export function LiveEngage({ eventId }: { eventId: number }) {
  const { data, error, reload } = useEngage(eventId);
  const [actionError, setActionError] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try { await fn(); await reload(); } catch (e: any) { setActionError(e?.message ?? 'Something went wrong'); }
  };

  if (!data) return <Text style={styles.muted}>{error ?? 'Loading…'}</Text>;
  if (!data.can_participate) {
    return (
      <Card style={{ gap: 6 }}>
        <Text style={styles.h2}>Tickets only</Text>
        <Text style={styles.muted}>Live polls and Q&A are for people who hold a ticket to this event.</Text>
      </Card>
    );
  }

  return (
    <View style={{ gap: 20 }}>
      <ErrorText>{actionError ?? error}</ErrorText>
      {data.can_manage && <NewPoll onCreate={(q, o) => run(() => api.createPoll(eventId, q, o))} />}

      <View style={{ gap: 12 }}>
        <Text style={styles.h2}>Polls</Text>
        {data.polls.length === 0 ? <Text style={styles.muted}>No polls yet.</Text> : null}
        {data.polls.map((p) => (
          <PollCard
            key={p.poll_id}
            poll={p}
            manage={data.can_manage}
            onVote={(oid) => run(() => api.votePoll(eventId, p.poll_id, oid))}
            onStatus={(s) => run(() => api.setPollStatus(eventId, p.poll_id, s))}
            onDelete={() => run(() => api.deletePoll(eventId, p.poll_id))}
          />
        ))}
      </View>

      <View style={{ gap: 12 }}>
        <Text style={styles.h2}>Questions</Text>
        <AskBox onAsk={(text) => run(() => api.askQuestion(eventId, text))} />
        {data.questions.length === 0 ? <Text style={styles.muted}>No questions yet. Be the first to ask.</Text> : null}
        {data.questions.map((q) => (
          <QuestionRow
            key={q.question_id}
            q={q}
            manage={data.can_manage}
            onUpvote={() => run(() => api.upvoteQuestion(eventId, q.question_id))}
            onAnswered={() => run(() => api.moderateQuestion(eventId, q.question_id, { answered: !q.answered }))}
            onHide={() => run(() => api.moderateQuestion(eventId, q.question_id, { hidden: true }))}
            onWithdraw={() => run(() => api.deleteQuestion(eventId, q.question_id))}
          />
        ))}
      </View>
    </View>
  );
}

function NewPoll({ onCreate }: { onCreate: (question: string, options: string[]) => void }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const ready = question.trim().length > 0 && filled.length >= 2;
  const create = () => { onCreate(question.trim(), filled); setQuestion(''); setOptions(['', '']); };
  return (
    <Card style={{ gap: 10 }}>
      <Text style={styles.h2}>Start a poll</Text>
      <Input placeholder="Your question" value={question} onChangeText={setQuestion} maxLength={200} />
      {options.map((o, i) => (
        <Input key={i} placeholder={`Option ${i + 1}`} value={o} maxLength={100} onChangeText={(v) => setOptions((p) => p.map((x, j) => (j === i ? v : x)))} />
      ))}
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {options.length < 6 && <Button title="Add option" size="sm" variant="ghost" onPress={() => setOptions((p) => [...p, ''])} />}
        <Button title="Open poll" size="sm" disabled={!ready} onPress={create} />
      </View>
    </Card>
  );
}

function PollCard({ poll, manage, onVote, onStatus, onDelete }: {
  poll: Poll; manage: boolean; onVote: (optionId: number) => void; onStatus: (s: 'OPEN' | 'CLOSED') => void; onDelete: () => void;
}) {
  const open = poll.status === 'OPEN';
  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.row}>
        <Text style={[styles.h3, { flex: 1 }]}>{poll.question}</Text>
        <Badge label={open ? 'Open' : 'Closed'} tone={open ? 'success' : 'neutral'} />
      </View>
      {poll.options.map((o) => {
        const pct = poll.total_votes ? Math.round((o.votes / poll.total_votes) * 100) : 0;
        const mine = poll.my_vote === o.option_id;
        return (
          <Pressable key={o.option_id} disabled={!open} onPress={() => onVote(o.option_id)} accessibilityRole="button" accessibilityLabel={`Vote ${o.label}`}>
            <View style={[styles.option, mine && { borderColor: colors.primary }]}>
              <View style={[styles.fill, { width: `${pct}%` }]} />
              <Text style={styles.optionLabel} numberOfLines={2}>{mine ? '✓ ' : ''}{o.label}</Text>
              <Text style={styles.optionPct}>{pct}% · {o.votes}</Text>
            </View>
          </Pressable>
        );
      })}
      <View style={styles.row}>
        <Text style={styles.muted}>{poll.total_votes} vote{poll.total_votes === 1 ? '' : 's'}{open && poll.my_vote ? ' · tap another option to change yours' : ''}</Text>
        {manage && (
          <View style={{ flexDirection: 'row', gap: 6, marginLeft: 'auto' }}>
            <Button title={open ? 'Close' : 'Reopen'} size="sm" variant="ghost" onPress={() => onStatus(open ? 'CLOSED' : 'OPEN')} />
            <Button title="Delete" size="sm" variant="ghost" onPress={onDelete} />
          </View>
        )}
      </View>
    </Card>
  );
}

function AskBox({ onAsk }: { onAsk: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <View style={styles.askRow}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Ask the organizer a question"
        placeholderTextColor="#98a2b3"
        maxLength={300}
        style={styles.askInput}
        onSubmitEditing={() => { if (text.trim()) { onAsk(text.trim()); setText(''); } }}
      />
      <Button title="Ask" size="sm" disabled={!text.trim()} onPress={() => { onAsk(text.trim()); setText(''); }} />
    </View>
  );
}

function QuestionRow({ q, manage, onUpvote, onAnswered, onHide, onWithdraw }: {
  q: LiveQuestion; manage: boolean; onUpvote: () => void; onAnswered: () => void; onHide: () => void; onWithdraw: () => void;
}) {
  return (
    <Card style={[{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }, q.answered && { opacity: 0.7 }]}>
      <Pressable onPress={onUpvote} disabled={q.mine} style={[styles.vote, q.i_upvoted && { backgroundColor: colors.primary }]} accessibilityLabel="Upvote">
        <Icon name="chevron-up" size={16} color={q.i_upvoted ? '#fff' : colors.textSoft} />
        <Text style={[styles.voteCount, q.i_upvoted && { color: '#fff' }]}>{q.upvotes}</Text>
      </Pressable>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <Text style={styles.qText}>{q.body}</Text>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          <Text style={styles.muted}>{q.mine ? 'You' : q.author}</Text>
          {q.answered ? <Badge label="Answered" tone="success" /> : null}
          {manage && <Button title={q.answered ? 'Mark open' : 'Mark answered'} size="sm" variant="ghost" onPress={onAnswered} />}
          {manage && <Button title="Hide" size="sm" variant="ghost" onPress={onHide} />}
          {!manage && q.mine && <Button title="Withdraw" size="sm" variant="ghost" onPress={onWithdraw} />}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 18, fontWeight: '800', color: colors.text },
  h3: { fontSize: 15, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(225,29,72,0.12)' },
  optionLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  optionPct: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  askRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  askInput: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.text },
  vote: { alignItems: 'center', justifyContent: 'center', width: 44, paddingVertical: 6, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  voteCount: { fontSize: 13, fontWeight: '800', color: colors.textSoft },
  qText: { fontSize: 14, color: colors.text, lineHeight: 20 },
});
