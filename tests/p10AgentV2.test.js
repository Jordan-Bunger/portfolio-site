import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSONA_TOURS,
  compileNaturalLanguagePrompt,
} from '../src/math/nlNavigator.js';
import {
  createTutorQuiz,
  explainActiveContext,
  gradeTutorQuizAnswer,
} from '../src/math/agentTutorQuiz.js';

test('P10.5: LocalSymbolicAgent compiles active-context explain, quiz, aesthetic, locale, spacetime & hub commands', () => {
  const explain = compileNaturalLanguagePrompt('explain what I am looking at', {
    sceneName: 'DataAITopic',
    dataAI: { groupId: 'sql-query-internals', topicId: 'joins-execution-plans' },
  });
  assert.equal(explain[0]?.toolCalls[0]?.name, 'explain_context');

  const quiz = compileNaturalLanguagePrompt('quiz me on hypergraphs');
  assert.equal(quiz[0]?.toolCalls[0]?.name, 'start_tutor_quiz');
  assert.equal(quiz[0]?.toolCalls[0]?.args?.domain, 'hypergraphs');

  const aes = compileNaturalLanguagePrompt('switch aesthetic to risograph');
  assert.equal(aes[0]?.toolCalls[0]?.name, 'set_aesthetic');
  assert.equal(aes[0]?.toolCalls[0]?.args?.aestheticId, 'risograph');

  const loc = compileNaturalLanguagePrompt('switch language to japanese');
  assert.equal(loc[0]?.toolCalls[0]?.name, 'set_locale');
  assert.equal(loc[0]?.toolCalls[0]?.args?.locale, 'ja');

  const st = compileNaturalLanguagePrompt('freeze time and auto-orbit');
  assert.equal(st[0]?.toolCalls[0]?.name, 'set_spacetime');
  assert.equal(st[0]?.toolCalls[0]?.args?.timeScale, 0);
  assert.equal(st[0]?.toolCalls[0]?.args?.mode, 'auto-orbit');

  const stop = compileNaturalLanguagePrompt('fly to seattle');
  assert.equal(stop[0]?.toolCalls[0]?.name, 'jump_about_stop');
  assert.equal(stop[0]?.toolCalls[0]?.args?.stopId, 'seattle');

  const ach = compileNaturalLanguagePrompt('open hall of achievements');
  assert.equal(ach[0]?.toolCalls[0]?.name, 'open_achievements');

  const struct = compileNaturalLanguagePrompt('open 4d tesseract polytope');
  assert.equal(struct[0]?.toolCalls[0]?.name, 'open_structure');
  assert.equal(struct[0]?.toolCalls[0]?.args?.structureId, 'polytopes');

  const dai = compileNaturalLanguagePrompt('open flash attention sram lab');
  assert.equal(dai[0]?.toolCalls[0]?.name, 'open_data_ai_topic');
  assert.equal(dai[0]?.toolCalls[0]?.args?.topicId, 'flash-attention-sram');
});

test('P10.5: 3D-Reactive Tutor Quiz generates 3 contextual questions, emits 3D highlight actions & grades cleanly', () => {
  const hgQuiz = createTutorQuiz({
    domain: 'auto',
    activeContext: { sceneName: 'Hypergraphs', hypergraph: { id: 'e3-03' } },
  });
  assert.equal(hgQuiz.domain, 'hypergraphs');
  assert.equal(hgQuiz.questions.length, 3);

  let state = hgQuiz;
  for (let i = 0; i < 3; i += 1) {
    const q = state.questions[state.currentIndex];
    const outcome = gradeTutorQuizAnswer(state, q.correctId);
    assert.equal(outcome.correct, true);
    assert.ok(outcome.highlightAction?.name, 'Each quiz answer should trigger a 3D highlight action');
    state = outcome.quiz;
    if (i === 2) {
      assert.equal(outcome.completedNow, true);
      assert.equal(state.finished, true);
      assert.equal(state.score, 3);
    }
  }

  const daiQuiz = createTutorQuiz({
    domain: 'auto',
    activeContext: {
      sceneName: 'DataAITopic',
      dataAI: { groupId: 'transformers-attention', topicId: 'scaled-dot-product-attention' },
    },
  });
  assert.equal(daiQuiz.domain, 'data-ai');
  assert.equal(daiQuiz.questions.length, 3);

  const expl = explainActiveContext({
    sceneName: 'DataAITopic',
    dataAI: { groupId: 'sql-query-internals', topicId: 'joins-execution-plans' },
  });
  assert.ok(expl.includes('Joins') || expl.includes('joins-execution-plans'));
});

test('P10.5: Expanded Persona Tours cover full site (5 stops each)', () => {
  assert.equal(PERSONA_TOURS.length, 4);
  for (const tour of PERSONA_TOURS) {
    assert.equal(tour.stops.length, 5, `Tour ${tour.id} should have 5 stops`);
  }
});
