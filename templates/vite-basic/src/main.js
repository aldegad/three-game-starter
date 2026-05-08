import { createThreeGame, start } from "@alex-kuma/three-game-starter";
import { createHermesPreset } from "@alex-kuma/three-game-starter/presets/hermes";
import "@alex-kuma/three-game-starter/styles.css";

const characters = [
  ["sukuma", "수쿠마", "/assets/static/team/sukuma.png"],
  ["howl", "하울", "/assets/static/team/howl.jpg"],
  ["tookdaki", "뚝딱이", "/assets/static/team/tookdaki.jpg"],
  ["darami", "다람이", "/assets/static/team/darami.jpg"],
  ["saemi", "새미", "/assets/static/team/saemi.jpg"],
  ["koon", "쿤", "/assets/static/team/koon.jpg"],
  ["bamdori", "밤토리", "/assets/static/team/bamdori.jpg"],
  ["kongkongi", "콩콩이", "/assets/static/team/kongkongi.jpg"],
  ["buri", "부리", "/assets/static/team/buri.jpg"],
  ["lumi", "루미", "/assets/static/team/lumi.jpg"],
  ["moongchi", "뭉치", "/assets/static/team/moongchi.jpg"],
  ["shuksshuki", "슉슉이", "/assets/static/team/shuksshuki.jpg"]
].map(([id, name, image]) => ({
  id,
  name,
  image,
  manifest: `/assets/generated/sprites/${id}/manifest.json`
}));

const game = createThreeGame({
  root: "#app",
  ...createHermesPreset(),
  characters
});

start(game);
