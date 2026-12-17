import {readFileSync as read, writeFileSync} from 'node:fs'
const get=file=>read('public/'+file,'utf8')
const script=get('model.js').replace(/^export /gm,'')+'\n'+get('app.js').replace(/^import .*$/gm,'').replace('const offline=false','const offline=true')
const html=get('index.html').replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+get('style.css')+'</style>').replace('<script type="module" src="/app.js"></script>',()=>'<script type="module">'+script+'</script>')
writeFileSync('Sprintloom.html',html)
