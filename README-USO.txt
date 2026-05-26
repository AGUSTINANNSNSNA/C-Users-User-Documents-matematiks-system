Matematiks Clases - uso simple

1. Abrir iniciar-matematiks.bat.
2. Entrar a http://127.0.0.1:5173 desde esta computadora.
3. Para usar desde otro celular o computadora de la misma red WiFi, entrar a:
   http://IP-DE-ESTA-COMPUTADORA:5173

Los datos quedan guardados en data.json, que funciona como base compartida del sistema.
No borrar data.json si se quieren conservar alumnos, packs, asistencias y agenda.

Acceso protegido:
- Usuario: matematiks
- PIN local por defecto: matematiks2026

Deploy permanente recomendado:
1. Subir esta carpeta a un repositorio de GitHub.
2. Crear un Web Service en Render usando render.yaml.
3. Render va a crear un disco persistente para guardar data.json.
4. Cambiar MATEMATIKS_PIN en Render por un PIN privado.

Seguridad:
- data.json queda ignorado por Git para no subir telefonos/emails reales.
- En Render, los datos quedan en el disco privado /var/data.
