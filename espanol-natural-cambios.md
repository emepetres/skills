# Cambios de `espanol-natural` respecto a `redactor-espanol-espana`

`espanol-natural` parte de `redactor-espanol-espana`, de Rodrigo Cabello y Unai Correa. Conserva su criterio editorial: prosa hilada, anglicismos del sector, títulos descriptivos y nada de eslóganes.

## Cambios, de más a menos importante

1. **Es mucho más ligera.** Pasa de unas 6.100 palabras en cinco archivos a unas 800 en uno. Hemos quitado lo que Claude ya hace bien sin que se lo pidan, lo repetido y los bancos de ejemplos.
2. **La fidelidad es más estricta.** Las causas, los contrastes y las valoraciones también cuentan como contenido, y solo se escriben si están en la fuente. Así se evita que el texto suene mejor a costa de añadir cosas.
3. **Usa menos conectores.** La original insistía tanto en enlazar frases que acababan sobrando. Ahora solo se pone uno si al quitarlo se pierde una relación que estaba en la fuente.
4. **La regla contra los eslóganes se ha reforzado.** La frase que solo sentencia se elimina entera, porque al integrarla en otra el eslogan seguía ahí. También incluye las coletillas finales del tipo "y quien acaba de llegar lo ve mejor que nadie".
5. **Cada género tiene su estructura.** El informe empieza por la recomendación, el correo explica qué ha pasado antes de pedir y los artículos con varios bloques llevan apartados.
6. **Distingue entre partir de notas y partir de un tema.** Con notas, desarrolla las abreviaturas sin añadir nada. Con un tema, aporta detalles concretos, pero no inventa cifras ni anécdotas.
7. **Es más sencilla de usar.** Desaparecen los cinco modos y la revisión final. Se activa a mano con `/writing:espanol-natural` y se aplica al resto de la sesión.
8. **Ya no contiene nombres de clientes ni de proyectos.** Los ejemplos de la original citaban un proyecto real, su ubicación y a nuestra empresa. Ahora son genéricos, así que la skill se puede publicar y usar en cualquier proyecto.

## Qué han mostrado las pruebas

- **Fidelidad.** En 12 textos con una versión anterior de la skill no hubo fallos graves, frente a 4 en otros 12 de Claude sin ella.
- **Escribir directamente o reescribir después.** En cinco parejas a ciegas quedaron empatadas. Reescribir gustó más al partir de un tema, y escribir directamente, al partir de notas. La skill mantiene la escritura directa, que gasta la mitad de tokens.
- **Frente a la original.** Solo la hemos comparado en unos pocos textos y no a ciegas, así que no podemos afirmar que escriba mejor. Lo que sí está claro es que es más corta y más fácil de mantener.

Los dos últimos ajustes, los apartados en artículos e informes y las coletillas finales, todavía no se han probado.
