# Lumbre

**Programa gratis de projection mapping (videomapping) que funciona en el navegador.** El lienzo es lo que ve tu proyector. Pon vídeos, dibujos y efectos, y arrastra sus esquinas y mallas hasta que encajen en la pared, el árbol de Navidad o una piedra grabada.

[English version](README.md)

![Lumbre ajustando una malla, con varios efectos](docs/images/create.png)

Lumbre es un solo archivo HTML. No hay que instalar nada ni crear una cuenta, y tus fotos y vídeos se quedan en tu ordenador.

## Pruébalo

1. **[Descarga Lumbre](https://github.com/ines-sanluis/lumbre/releases/latest/download/lumbre.html)** y ábrelo con Chrome o Edge.
2. La primera vez se abre una guía corta. Puedes volver a verla con **Guía**, e incluye los problemas más comunes.

## Cómo funciona

Los cuatro pasos de arriba enseñan solo lo que hace falta en cada momento. Puedes ir y volver cuando quieras.

1. **Proyector**: abre su ventana y pulsa **Pantalla completa**. Si Chrome pide permiso para gestionar ventanas, acéptalo y Lumbre la llevará al proyector. Si no, arrástrala tú primero. La pared muestra una rejilla: su borde es todo lo que puedes iluminar.
2. **Añadir**: vídeos, imágenes, efectos y dibujos guardados. Hay dos tipos de herramientas: **Zonas**, huecos que rellenas, y **Dibujo**, trazos de luz.
3. **Ajustar**: arrastra las cuatro esquinas mirando la pared y usa la **Malla** para relieves y curvas. Puedes mover los puntos en tu pantalla o directamente en la pared, y afinar con las flechas.
4. **Función**: empieza la proyección, cambia de escena con las teclas numéricas o señala algo con el puntero de luz (tecla `L`).

### Ver la pared en tu pantalla

En el primer paso, **Usar una foto de la pared** proyecta una rejilla numerada. Haz una foto que la contenga, aunque salga más pared, y arrastra cuatro números a sus esquinas. Lumbre recorta y endereza la foto a lo que cubre el proyector: lo que dibujes encima cae en su sitio. En superficies planas es exacto. En relieves, termina con la malla.

### Dibujar en la pared

Enciende **Luz blanca**, elige _Líneas_ o _A mano_ y dibuja en la ventana del proyector, encima del objeto real. Con _Líneas_, el clic derecho empieza otra línea. **Intro** termina cualquier herramienta, así que no hace falta volver al ordenador.

### Girar tu vista

La flecha circular de arriba gira 90° lo que ves en el ordenador, para cuando el proyector está de lado o del revés. La pared no cambia.

### Líneas que se dibujan

Elige una línea o un grupo entero y su animación: que se dibuje **una vez** y se quede, que se dibuje en bucle, una luz que corre, que lata o rayas en marcha. En la función, **Empezar desde el principio** la dibuja de nuevo. En un grupo, marca **Dibujar las capas una tras otra** para que cada parte espere a la anterior.

### Duplicar

Elige una capa o un grupo y pulsa **Duplicar**, o `Cmd`/`Ctrl` + `D`. Cada copia se cambia por separado.

### Varios dibujos en un proyecto

**Añadir dibujo (JSON)** añade una copia guardada al proyecto abierto, como un grupo de capas. Cada uno se ajusta por separado.

## Consejos

- Configura el proyector como pantalla ampliada, no duplicada.
- No muevas el proyector después de empezar a ajustar.
- Ajusta primero las cuatro esquinas y usa la malla más pequeña que te sirva.
- El negro no proyecta luz. Usa colores vivos y apaga las luces.
- Usa vídeos `.mp4` (H.264).

La documentación para desarrollar está en inglés, en el [README principal](README.md) y en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licencia

[MIT](LICENSE)
