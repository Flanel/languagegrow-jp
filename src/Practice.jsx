import React,{useState} from 'react'
import practice from '../public/packs/practice-v1.json'

const categories=[['all','Semua'],['dialog','Percakapan'],['reading','Pemahaman bacaan'],['grammar','Tata bahasa']]
const typeLabel=Object.fromEntries(categories)
export default function Practice({say,notify}){
 const [category,setCategory]=useState('all'),[selected,setSelected]=useState(null)
 const [index,setIndex]=useState(0),[choice,setChoice]=useState(null),[results,setResults]=useState([])
 const [showGuide,setShowGuide]=useState(false),[guided,setGuided]=useState(false),[finished,setFinished]=useState(false)
 const [role,setRole]=useState(''),[revealed,setRevealed]=useState([])
 const module=practice.sets.find(s=>s.id===selected)
 const question=module?.questions[index]
 const result=results[index]
 function start(id){setSelected(id);setIndex(0);setChoice(null);setResults([]);setShowGuide(false);setGuided(false);setFinished(false);setRole('');setRevealed([])}
 function submit(){if(choice===null||result)return;setResults(r=>[...r,{choice,correct:choice===question.correct,guided}])}
 function advance(){if(index+1===module.questions.length){setFinished(true);return}setIndex(index+1);setChoice(null);}
 function toggleGuide(){if(!showGuide)setGuided(true);setShowGuide(v=>!v)}
 if(!module)return <><div className="page-intro"><div className="eyebrow">Fondasi menuju JLPT N5</div><h1>Praktik bahasa Jepang</h1><p>Terapkan kosakata dan tata bahasa dalam percakapan, bacaan, dan situasi sehari-hari.</p></div>
  <div className="practice-filters" role="group" aria-label="Jenis latihan">{categories.map(([id,label])=><button key={id} aria-pressed={category===id} className={category===id?'filter selected':'filter'} onClick={()=>setCategory(id)}>{label}</button>)}</div>
  <div className="practice-list">{practice.sets.filter(s=>category==='all'||s.type===category).map(s=><button className="practice-list-item" key={s.id} onClick={()=>start(s.id)}><div><span className="practice-type">{typeLabel[s.type]}</span><h2>{s.title}</h2><p>{s.goal}</p></div><span className="practice-count">{s.questions.length} soal <span aria-hidden="true">›</span></span></button>)}</div>
  <p className="footnote">Latihan ini dapat diulang kapan saja. Hasilnya ditampilkan setelah selesai dan tidak mengubah jadwal pengulangan terjadwal.</p></>
 if(finished){const correct=results.filter(r=>r.correct).length;const independent=results.filter(r=>r.correct&&!r.guided).length
  return <section className="practice-detail"><button className="text-btn" onClick={()=>setSelected(null)}>‹ Kembali ke daftar praktik</button><div className="study-card"><div className="practice-type">Hasil latihan</div><h1>{module.title}</h1><div className="practice-score"><strong>{correct}/{results.length}</strong><span>jawaban benar, termasuk jawaban dengan panduan</span></div><p>{independent} jawaban benar sebelum panduan dibuka. Hasil latihan ini tidak menambah kredit FSRS.</p><div className="section-head"><h2>Ringkasan pembahasan</h2></div>{module.questions.map((q,i)=><div className="answer-box" key={i}><span>Soal {i+1} · {results[i].correct?'Benar':'Perlu ditinjau'}{results[i].guided?' · Dengan panduan':''}</span><strong>{q.prompt}</strong><p>Jawaban Anda: {q.options[results[i].choice]}</p><p>Jawaban tepat: {q.options[q.correct]}</p><p>{q.explanation}</p></div>)}<div className="rating-buttons"><button className="secondary" onClick={()=>setSelected(null)}>Pilih latihan lain</button><button className="primary" onClick={()=>start(module.id)}>Ulangi latihan</button></div></div></section>
 }
 return <section className="practice-detail">
  <button className="text-btn" onClick={()=>{if(results.length===0||window.confirm('Kembali ke daftar? Hasil latihan ini belum disimpan.'))setSelected(null)}}>‹ Kembali ke daftar praktik</button>
  <div className="practice-heading"><div className="practice-type">{typeLabel[module.type]}</div><h1>{module.title}</h1><p>{module.context}</p></div>
  <div className="practice-columns">
   <article className="practice-reference">
    <div className="section-head reference-head"><h2>{module.type==='dialog'?'Percakapan':module.type==='reading'?'Teks bacaan':'Panduan tata bahasa'}</h2>{module.lines.length>0&&!role&&<button className="text-btn" onClick={()=>say(module.lines.map(l=>l.ja).join(' '),notify)}>Dengarkan semua</button>}</div>
    {module.type==='dialog'&&<div className="role-select"><label>Latihan peran<select value={role} onChange={e=>{setRole(e.target.value);setRevealed([]);if(e.target.value)setGuided(true)}}><option value="">Baca seluruh dialog</option>{[...new Set(module.lines.map(l=>l.speaker))].map(name=><option key={name} value={name}>Berperan sebagai {name}</option>)}</select></label>{role&&<p>Ucapkan respons Anda terlebih dahulu, lalu buka contoh jawaban. Latihan ini tidak menilai pelafalan.</p>}</div>}
    {module.lines.map((line,i)=>{const hidden=role===line.speaker&&!revealed.includes(i);return <div className="dialog-line" key={i}><div className="dialog-speaker">{line.speaker}{!hidden&&<button className="quiet audio-inline" onClick={()=>say(line.ja,notify)} aria-label={'Dengarkan baris '+(i+1)}>Dengarkan</button>}</div>{hidden?<div className="role-prompt"><p>{line.id}</p><button className="secondary" onClick={()=>setRevealed(r=>[...r,i])}>Lihat contoh respons</button></div>:<><p className="dialog-ja" lang="ja">{line.ja}</p>{showGuide&&<div className="dialog-translation"><p>{line.reading}</p><p>{line.id}</p></div>}</>}</div>})}
    <button className="secondary full" onClick={toggleGuide} aria-expanded={showGuide}>{showGuide?'Sembunyikan panduan':'Tampilkan panduan dan terjemahan'}</button>
    {(showGuide)&&<div className="usage-note"><h3>Catatan penggunaan</h3><p>{module.note}</p></div>}
    <p className="practice-disclaimer">Panduan membantu memahami materi. Setelah panduan dibuka, soal selanjutnya juga ditandai sebagai latihan dengan bantuan.</p>
   </article>
   <div className="study-card contextual-question">
    <div className="question-meta"><span>Soal {index+1} dari {module.questions.length}</span><span>{guided?'Dengan panduan':'Latihan konteks'}</span></div><div className="study-track"><span style={{width:(100*results.length/module.questions.length)+'%'}}/></div>
    <h2>{question.prompt}</h2>
    <div className="choices">{question.options.map((o,i)=><button key={i} disabled={!!result} aria-pressed={choice===i} className={'choice '+(choice===i?'selected ':'')+(result&&i===question.correct?'answer-correct ':result&&choice===i?'answer-wrong ':'')} onClick={()=>setChoice(i)}><span className="choice-letter">{String.fromCharCode(65+i)}</span><span>{o}</span>{result&&i===question.correct&&<span className="option-status">Tepat</span>}</button>)}</div>
    {result?<><div className="answer-box" role="status"><div className={'result-label '+(result.correct?'good':'bad')}>{result.correct?'Jawaban tepat':'Jawaban belum tepat'}</div><strong>{question.options[question.correct]}</strong><p>{question.explanation}</p></div><button className="primary full" onClick={advance}>{index+1===module.questions.length?'Lihat hasil':'Soal berikutnya'}</button></>:<button className="primary full" onClick={submit} disabled={choice===null}>Periksa jawaban</button>}
   </div>
  </div>
 </section>
}
