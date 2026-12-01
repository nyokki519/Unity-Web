// An original sparse café motif. Keep the per-note tail and level small so
// the tiles remain intelligible during closely spaced calls.
const themes={
  home:{beat:.56, chords:[[57,60,64,67],[53,57,60,64],[55,59,62,65],[52,55,59,62]]},
  table:{beat:.64,chords:[[55,58,62,65],[51,55,58,62],[53,57,60,63],[50,53,57,60]]},
  riichi:{beat:.46,chords:[[50,57,60,65],[48,55,58,65],[46,53,57,62],[45,52,55,61]]},
  result:{beat:.68,chords:[[53,57,60,64],[55,59,62,65],[52,55,60,64],[48,55,59,64]]}
};
const arpeggio=[0,2,1,3,0,1,2,3];

export function createMahjongMusic(context){
  const bus=context.createGain();
  bus.gain.value=0;
  bus.connect(context.destination);
  const voices=new Set();
  let timer,theme,step=0,next=0;
  function note(midi,when,length,level){
    const osc=context.createOscillator(),volume=context.createGain();
    osc.type='sine';
    osc.frequency.value=440*2**((midi-69)/12);
    volume.gain.setValueAtTime(.0001,when);
    volume.gain.exponentialRampToValueAtTime(level,when+.014);
    volume.gain.exponentialRampToValueAtTime(.0001,when+length);
    osc.connect(volume).connect(bus);
    const voice={osc,volume};
    voices.add(voice);
    osc.onended=()=>{voices.delete(voice);osc.disconnect();volume.disconnect();};
    osc.start(when);
    osc.stop(when+length+.02);
  }
  function schedule(){
    const now=context.currentTime;
    if(next<now)next=now+.025;
    while(next<now+.18){
      const {beat,chords}=themes[theme], chord=chords[Math.floor(step/8)%chords.length];
      note(chord[arpeggio[step%8]],next,beat*1.25,.023);
      if(step%8===0)note(chord[0]-12,next,beat*2.8,.017);
      next+=beat*.5;
      step++;
    }
  }
  function stop(){
    clearInterval(timer);
    timer=undefined;
    for(const {osc} of voices){try{osc.stop();}catch{/* The note has already ended. */}}
    voices.clear();
  }
  function sync(name,level){
    if(!name||!level){stop();bus.gain.value=0;return;}
    bus.gain.setTargetAtTime(level,context.currentTime,.08);
    if(name===theme&&timer)return;
    stop();
    theme=name;
    step=0;
    next=context.currentTime+.03;
    timer=setInterval(schedule,90);
    schedule();
  }
  return {sync};
}
