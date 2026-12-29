// Include the exact production JS and CSS bytes; gzip only changes transport.
// Modern desktop Chrome, Edge and other DecompressionStream-capable browsers
// can run this locally without HTTP, a service worker, or an external CDN.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const html = readFileSync("dist/index.html", "utf8")
  .replace(/<script[^>]*src="\.\/([^"]+)"[^>]*><\/script>/, (_, file) => {
    const packed=gzipSync(readFileSync("dist/"+file),{level:9}).toString("base64");
    return '<script type="module">'+
      'try{if(!("DecompressionStream" in globalThis))throw new Error("当前浏览器不支持离线解压");'+
      'const bytes=Uint8Array.from(atob("'+packed+'"),c=>c.charCodeAt(0));'+
      'const source=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();'+
      'const code=document.createElement("script");code.type="module";code.textContent=source;document.head.appendChild(code);'+
      '}catch(error){console.error(error);document.getElementById("detail").textContent="离线版需要近期 Chrome 或 Edge 浏览器；也可使用在线试玩站。"}'+
      '</script>'
  }).replace(/<link[^>]*href="\.\/([^"]+.css)"[^>]*>/,(_,file)=>"<style>"+readFileSync("dist/"+file,"utf8")+"</style>");
const credits=["three","rapier"].map(name=>name+"\n"+readFileSync("public/licenses/"+name+".txt","utf8")).join("\n");
writeFileSync("Rolly.html",html+"\n<!--\n"+credits.replaceAll("--","- -")+"\n-->");
