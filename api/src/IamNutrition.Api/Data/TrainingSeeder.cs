using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Starting exercise library and example programs.
/// METs: cardio = the catalog of Dom's Excel ("Kcal exercice", same values as NutritionSettings.Exercises);
/// the rest = Compendium of Physical Activities, by type of effort (compound with load 5.0, machine or isolation 3.5,
/// body weight 3.8, light core 2.8, vigorous intervals 8.0). To validate with Dom (and Pat's MET table).
/// </summary>
public static class TrainingSeeder
{
    private sealed record Ex(string Name, ExerciseKind Kind, MuscleGroup Muscle, Equipment Eq, TrainingLevel Level, ExerciseMeasure Measure, double Met, string Steps);

    private const ExerciseKind S = ExerciseKind.Strength, C = ExerciseKind.Cardio, M = ExerciseKind.Mobility;
    private const TrainingLevel B = TrainingLevel.Beginner, I = TrainingLevel.Intermediate, A = TrainingLevel.Advanced;
    private const ExerciseMeasure R = ExerciseMeasure.Reps, Sec = ExerciseMeasure.Seconds, Min = ExerciseMeasure.Minutes;

    private static readonly Ex[] Library =
    [
        new("Squat au poids du corps", S, MuscleGroup.Legs, Equipment.None, B, R, 3.8, "Pieds à la largeur des épaules.\nDescends comme pour t'asseoir, dos droit, genoux dans l'axe des pieds.\nRemonte en poussant dans les talons."),
        new("Squat gobelet", S, MuscleGroup.Legs, Equipment.Dumbbells, B, R, 5.0, "Tiens un haltère contre la poitrine.\nDescends, coudes entre les genoux, dos droit.\nRemonte en poussant dans les talons."),
        new("Fentes avant", S, MuscleGroup.Legs, Equipment.None, B, R, 3.8, "Fais un grand pas vers l'avant.\nDescends jusqu'à ce que les deux genoux soient à 90°.\nReviens et alterne les jambes."),
        new("Fentes arrière", S, MuscleGroup.Legs, Equipment.None, B, R, 3.8, "Fais un grand pas vers l'arrière.\nDescends le genou arrière près du sol.\nReviens et alterne les jambes."),
        new("Presse à cuisses", S, MuscleGroup.Legs, Equipment.Machine, B, R, 3.5, "Pieds à plat au milieu de la plateforme.\nPlie les genoux sans décoller le bas du dos.\nPousse sans verrouiller les genoux."),
        new("Extension des jambes", S, MuscleGroup.Legs, Equipment.Machine, B, R, 3.5, "Assis, chevilles derrière le coussin.\nTends les jambes, puis redescends lentement."),
        new("Soulevé de terre roumain", S, MuscleGroup.Legs, Equipment.Dumbbells, I, R, 5.0, "Haltères devant les cuisses, genoux légèrement fléchis.\nPenche-toi en reculant les hanches, dos droit.\nRemonte en serrant les fessiers."),
        new("Soulevé de terre", S, MuscleGroup.FullBody, Equipment.Barbell, A, R, 6.0, "Barre au-dessus du milieu des pieds.\nDos droit, pousse le sol avec les jambes.\nTermine debout, hanches en extension."),
        new("Montée sur les orteils (mollets)", S, MuscleGroup.Legs, Equipment.None, B, R, 2.8, "Debout, monte sur la pointe des pieds.\nRedescends lentement."),
        new("Pont fessier", S, MuscleGroup.Glutes, Equipment.None, B, R, 2.8, "Couché sur le dos, genoux pliés.\nMonte les hanches en serrant les fessiers.\nRedescends lentement."),
        new("Hip thrust à la barre", S, MuscleGroup.Glutes, Equipment.Barbell, I, R, 5.0, "Haut du dos appuyé sur un banc, barre sur les hanches.\nMonte les hanches jusqu'à l'horizontale.\nRedescends lentement."),
        new("Pompes", S, MuscleGroup.Chest, Equipment.None, B, R, 3.8, "Mains un peu plus larges que les épaules.\nCorps droit de la tête aux pieds.\nDescends la poitrine près du sol et pousse."),
        new("Pompes sur les genoux", S, MuscleGroup.Chest, Equipment.None, B, R, 2.8, "Comme une pompe, genoux au sol.\nCorps droit des genoux à la tête."),
        new("Développé couché à la barre", S, MuscleGroup.Chest, Equipment.Barbell, I, R, 5.0, "Couché sur le banc, pieds au sol.\nDescends la barre au milieu de la poitrine.\nPousse jusqu'aux bras tendus."),
        new("Développé couché aux haltères", S, MuscleGroup.Chest, Equipment.Dumbbells, B, R, 5.0, "Couché sur le banc, un haltère dans chaque main.\nDescends jusqu'aux côtés de la poitrine.\nPousse vers le haut."),
        new("Tractions", S, MuscleGroup.Back, Equipment.PullUpBar, A, R, 3.8, "Mains un peu plus larges que les épaules.\nMonte jusqu'au menton au-dessus de la barre.\nRedescends bras tendus."),
        new("Rowing à un bras", S, MuscleGroup.Back, Equipment.Dumbbells, B, R, 5.0, "Un genou et une main sur un banc.\nTire l'haltère vers la hanche, coude près du corps.\nRedescends lentement."),
        new("Tirage vertical à la poulie", S, MuscleGroup.Back, Equipment.Machine, B, R, 3.5, "Assis, mains larges sur la barre.\nTire la barre vers le haut de la poitrine.\nRemonte lentement."),
        new("Rowing assis à la poulie", S, MuscleGroup.Back, Equipment.Machine, B, R, 3.5, "Assis, dos droit.\nTire la poignée vers le ventre en serrant les omoplates.\nReviens lentement."),
        new("Rowing à l'élastique", S, MuscleGroup.Back, Equipment.Band, B, R, 3.5, "Élastique fixé devant toi à la hauteur de la poitrine.\nTire vers toi en serrant les omoplates."),
        new("Développé militaire aux haltères", S, MuscleGroup.Shoulders, Equipment.Dumbbells, B, R, 5.0, "Haltères à la hauteur des épaules.\nPousse au-dessus de la tête sans cambrer le dos."),
        new("Élévations latérales", S, MuscleGroup.Shoulders, Equipment.Dumbbells, B, R, 3.5, "Bras le long du corps.\nMonte les bras sur les côtés jusqu'à la hauteur des épaules."),
        new("Flexion des biceps", S, MuscleGroup.Arms, Equipment.Dumbbells, B, R, 3.5, "Coudes collés au corps.\nMonte les haltères vers les épaules, redescends lentement."),
        new("Extension des triceps", S, MuscleGroup.Arms, Equipment.Dumbbells, B, R, 3.5, "Un haltère à deux mains au-dessus de la tête.\nDescends derrière la tête en pliant les coudes, puis remonte."),
        new("Dips sur banc", S, MuscleGroup.Arms, Equipment.None, B, R, 3.8, "Mains sur le bord d'un banc derrière toi.\nPlie les coudes pour descendre, puis pousse."),
        new("Planche", S, MuscleGroup.Core, Equipment.None, B, Sec, 3.8, "Sur les avant-bras et les orteils.\nCorps droit, ventre serré, ne laisse pas tomber les hanches."),
        new("Planche latérale", S, MuscleGroup.Core, Equipment.None, I, Sec, 3.8, "Sur un avant-bras, corps de côté.\nHanches hautes, corps droit. Change de côté."),
        new("Redressements assis", S, MuscleGroup.Core, Equipment.None, B, R, 2.8, "Couché, genoux pliés.\nDécolle les épaules du sol en contractant le ventre."),
        new("Dead bug", S, MuscleGroup.Core, Equipment.None, B, R, 2.8, "Couché sur le dos, bras et jambes vers le plafond.\nAllonge un bras et la jambe opposée sans décoller le bas du dos."),
        new("Grimpeur", C, MuscleGroup.Core, Equipment.None, I, Sec, 8.0, "Position de pompe.\nRamène les genoux vers la poitrine en alternance, rapidement."),
        new("Burpees", C, MuscleGroup.FullBody, Equipment.None, I, R, 8.0, "Accroupis, mains au sol, saute en position de pompe.\nReviens accroupi, puis saute vers le haut."),
        new("Sauts avec écart", C, MuscleGroup.Cardio, Equipment.None, B, Sec, 8.0, "Saute en écartant bras et jambes, puis reviens."),
        new("Balancé de kettlebell", S, MuscleGroup.FullBody, Equipment.Kettlebell, I, R, 6.0, "Kettlebell entre les jambes, dos droit.\nPousse les hanches vers l'avant pour la monter à la hauteur des épaules."),
        new("Marche (5 km/h)", C, MuscleGroup.Cardio, Equipment.None, B, Min, 4.5, "Rythme où tu peux parler, mais pas chanter."),
        new("Jogging modéré", C, MuscleGroup.Cardio, Equipment.None, B, Min, 7.0, "Rythme confortable, tu peux dire quelques mots."),
        new("Course (10-12 km/h)", C, MuscleGroup.Cardio, Equipment.None, I, Min, 10.4, "Rythme soutenu."),
        new("Vélo modéré", C, MuscleGroup.Cardio, Equipment.None, B, Min, 6.8, "Dehors ou sur vélo stationnaire, effort moyen."),
        new("Vélo intense", C, MuscleGroup.Cardio, Equipment.None, I, Min, 8.0, "Effort élevé, la respiration est forte."),
        new("Elliptique", C, MuscleGroup.Cardio, Equipment.CardioMachine, B, Min, 5.0, "Effort moyen, dos droit."),
        new("Rameur", C, MuscleGroup.Cardio, Equipment.CardioMachine, B, Min, 7.0, "Pousse d'abord avec les jambes, puis tire avec les bras."),
        new("Corde à sauter", C, MuscleGroup.Cardio, Equipment.None, I, Min, 11.8, "Petits sauts sur la pointe des pieds."),
        new("Natation", C, MuscleGroup.Cardio, Equipment.None, I, Min, 5.8, "Longueurs à rythme moyen."),
        new("Randonnée", C, MuscleGroup.Cardio, Equipment.None, B, Min, 6.0, "Sentier avec dénivelé."),
        new("Ski de fond", C, MuscleGroup.Cardio, Equipment.None, I, Min, 9.0, "Rythme moyen."),
        new("Étirements", M, MuscleGroup.Mobility, Equipment.None, B, Min, 2.3, "Tiens chaque étirement 20 à 30 secondes, sans douleur."),
        new("Yoga", M, MuscleGroup.Mobility, Equipment.None, B, Min, 2.5, "Séance douce, à ton rythme."),
        new("Pilates", M, MuscleGroup.Core, Equipment.None, B, Min, 3.0, "Mouvements contrôlés, ventre engagé."),
        new("HIIT à vélo", C, MuscleGroup.Cardio, Equipment.CardioMachine, I, Sec, 8, "Accélère en gardant le bassin stable, puis pédale doucement pendant la récupération."),
        new("Mobilité des chevilles et des hanches", M, MuscleGroup.Mobility, Equipment.None, B, Min, 2.5, "Avance le genou vers le mur sans décoller le talon. Alterne avec des cercles de hanche."),
        new("Circuit sans matériel", C, MuscleGroup.Cardio, Equipment.None, B, Sec, 3.8, "Enchaîne marche rapide, squats et pompes au mur. Prends 15 secondes entre les postes."),
        new("Transport fonctionnel", C, MuscleGroup.Cardio, Equipment.None, B, Sec, 3.8, "Marche avec une charge légère près du corps. Change de main à mi-parcours."),
        new("Marche à faible impact", C, MuscleGroup.Cardio, Equipment.None, B, Min, 3, "Alterne la marche sur place et les pas latéraux, sans sauter."),
        new("Course et marche", C, MuscleGroup.Cardio, Equipment.None, B, Sec, 7, "Trottine à une allure confortable. Marche pendant la récupération."),
        new("Soccer · Conduite de balle", C, MuscleGroup.Cardio, Equipment.None, B, Sec, 4.5, "Slalome entre quatre cônes en alternant les pieds. Reviens en marchant."),
        new("Soccer · Passes au mur", C, MuscleGroup.Cardio, Equipment.None, B, R, 4.5, "Alterne les pieds, contrôle le retour puis vise une cible au mur."),
        new("Danse en rythme", C, MuscleGroup.Cardio, Equipment.None, B, Min, 4.5, "Commence par un pas de côté puis croise un pied derrière l’autre. Change de côté."),
        new("Boxe sans contact", C, MuscleGroup.Cardio, Equipment.None, B, Sec, 4.5, "Frappe dans le vide sans verrouiller les coudes. Ramène les mains en garde."),
        new("Mobilité thoracique", M, MuscleGroup.Mobility, Equipment.None, B, Min, 2.5, "À quatre pattes, ouvre un bras vers le plafond en tournant le buste. Alterne les côtés."),
    ];

    /// <summary>Adds the exercises not there yet (by name). Never touches an exercise edited by the team.</summary>
    public static async Task<int> SeedAsync(AppDbContext db)
    {
        var known = (await db.Exercises.Select(e => e.NormalizedName).ToListAsync()).ToHashSet();
        var added = 0;
        foreach (var x in Library)
        {
            var key = TextNormalizer.Normalize(x.Name);
            if (known.Contains(key)) continue;
            db.Exercises.Add(new Exercise
            {
                Name = x.Name, NormalizedName = key, Kind = x.Kind, Muscle = x.Muscle, Equipment = x.Eq, Level = x.Level,
                Measure = x.Measure, Met = x.Met, Instructions = x.Steps, Source = "seed",
            });
            added++;
        }
        if (added > 0) await db.SaveChangesAsync();
        return added;
    }

    private sealed record Row(int Day, string Exercise, int Sets, int Amount, int? Rest = null, string? Note = null);
    private sealed record Prog(string Name, TrainingGoal Goal, TrainingLevel Level, TrainingPlace Place, int Weeks, bool Free, string Summary, string Description, Row[] Rows, string? Cover = null, Guid? SeedId = null);

    private const string Example = "\n\nProgramme exemple, à valider par Dom avant le lancement.";

    private static readonly Prog[] Programs =
    [
        new("Départ · 2 semaines", TrainingGoal.Start, B, TrainingPlace.Home, 2, true,
            "2 séances et 2 marches par semaine, à la maison, sans matériel",
            "Pour reprendre le rythme en douceur : deux séances complètes au poids du corps et des marches." + Example,
            [
                new(0, "Squat au poids du corps", 3, 12, 60), new(0, "Pompes sur les genoux", 3, 10, 60), new(0, "Pont fessier", 3, 15, 45),
                new(0, "Rowing à l'élastique", 3, 12, 60), new(0, "Planche", 3, 30, 45),
                new(2, "Marche (5 km/h)", 1, 30), new(2, "Étirements", 1, 10),
                new(4, "Fentes arrière", 3, 10, 60), new(4, "Pompes", 3, 8, 60), new(4, "Dead bug", 3, 10, 45),
                new(4, "Montée sur les orteils (mollets)", 3, 15, 45), new(4, "Planche latérale", 2, 20, 45),
                new(5, "Marche (5 km/h)", 1, 40),
            ]),
        new("Force au gym", TrainingGoal.Strength, I, TrainingPlace.Gym, 8, false,
            "3 séances : bas du corps, haut du corps, corps complet",
            "Pour gagner de la force avec des charges. Augmente le poids quand les répétitions deviennent faciles." + Example,
            [
                new(0, "Squat gobelet", 4, 10, 90), new(0, "Soulevé de terre roumain", 4, 10, 90), new(0, "Presse à cuisses", 3, 12, 90),
                new(0, "Montée sur les orteils (mollets)", 3, 15, 60), new(0, "Planche", 3, 45, 60),
                new(2, "Développé couché aux haltères", 4, 10, 90), new(2, "Tirage vertical à la poulie", 4, 10, 90),
                new(2, "Développé militaire aux haltères", 3, 10, 90), new(2, "Rowing assis à la poulie", 3, 12, 60),
                new(2, "Flexion des biceps", 3, 12, 60), new(2, "Extension des triceps", 3, 12, 60),
                new(4, "Hip thrust à la barre", 4, 10, 90), new(4, "Rowing à un bras", 3, 10, 60), new(4, "Pompes", 3, 12, 60),
                new(4, "Balancé de kettlebell", 3, 15, 60), new(4, "Dead bug", 3, 10, 45),
            ]),
        new("Mon premier 5 km", TrainingGoal.Cardio, B, TrainingPlace.Outdoor, 8, false,
            "3 sorties par semaine pour courir 5 km",
            "Alterne course et marche, puis allonge les périodes de course chaque semaine." + Example,
            [
                new(1, "Jogging modéré", 3, 5, 60, "1 minute de marche entre chaque période"), new(1, "Étirements", 1, 10),
                new(3, "Marche (5 km/h)", 1, 30),
                new(5, "Jogging modéré", 2, 10, 120, "2 minutes de marche entre les deux"), new(5, "Étirements", 1, 10),
            ]),
        new("Cardio · Trouve ta cadence", TrainingGoal.Cardio, B, TrainingPlace.Gym, 2, false,
            "Cardio · Elliptique · 2 séances par semaine",
            "Lundi — 3 × 3 min à rythme modéré et 1 min facile. Jeudi — 12 min en continu à une allure qui permet de parler. Semaine 2 — Ajoute 2 min faciles à la séance B. Exemple à valider.",
            [
                new(0, "Elliptique", 3, 3, 60, "3 × 3 min à rythme modéré et 1 min facile"),
                new(3, "Elliptique", 1, 12, null, "12 min en continu à une allure qui permet de parler")
            ], "/training/move-38.webp", new Guid("81b43f30-5591-4c00-aac2-000000000001")),
        new("Musculation · Deux haltères", TrainingGoal.Strength, I, TrainingPlace.Gym, 2, false,
            "Musculation · Deux haltères et un banc · 2 séances par semaine",
            "Lundi — 2 tours de 8 squats gobelet et 8 tirages par bras. Jeudi — 2 tours de 8 soulevés de terre roumains et 8 développés sur banc. Semaine 2 — Passe à 9 répétitions si le mouvement reste stable. Exemple à valider.",
            [
                new(0, "Squat gobelet", 2, 8, 60, "2 tours de 8 squats gobelet et 8 tirages par bras"),
                new(0, "Rowing à un bras", 2, 8, 60, null),
                new(3, "Soulevé de terre roumain", 2, 8, 60, "2 tours de 8 soulevés de terre roumains et 8 développés sur banc"),
                new(3, "Développé couché aux haltères", 2, 8, 60, null)
            ], "/training/move-1.webp", new Guid("81b43f30-5591-4c00-aac2-000000000002")),
        new("Yoga · De la table à la montagne", TrainingGoal.Mobility, B, TrainingPlace.Home, 2, false,
            "Yoga · Tapis · 2 séances par semaine",
            "Lundi — 3 cycles de chat-vache, posture de l’enfant et table, 4 respirations par posture. Jeudi — 2 cycles de montagne, guerrier II de chaque côté et montagne, 5 respirations par posture. Semaine 2 — Ajoute une respiration par posture. Exemple à valider.",
            [
                new(0, "Yoga", 3, 3, 30, "3 cycles de chat-vache, posture de l’enfant et table, 4 respirations par posture"),
                new(3, "Yoga", 2, 5, 30, "2 cycles de montagne, guerrier II de chaque côté et montagne, 5 respirations par posture")
            ], "/training/move-45.webp", new Guid("81b43f30-5591-4c00-aac2-000000000003")),
        new("HIIT · Intervalles à vélo", TrainingGoal.Cardio, I, TrainingPlace.Gym, 2, false,
            "HIIT · Vélo stationnaire · intermédiaire · 2 séances par semaine",
            "Lundi — 5 min faciles, 6 × 20 s soutenues avec 70 s faciles entre les efforts, puis 5 min faciles. Jeudi — 5 min faciles, 5 × 30 s soutenues avec 90 s faciles entre les efforts, puis 5 min faciles. Semaine 2 — Ajoute un intervalle à A si tu récupères bien. Exemple à valider.",
            [
                new(0, "Vélo modéré", 1, 5, null, "5 min faciles, 6 × 20 s soutenues avec 70 s faciles entre les efforts, puis 5 min faciles"),
                new(0, "HIIT à vélo", 6, 20, 70, null),
                new(0, "Vélo modéré", 1, 5, null, null),
                new(3, "Vélo modéré", 1, 5, null, "5 min faciles, 5 × 30 s soutenues avec 90 s faciles entre les efforts, puis 5 min faciles"),
                new(3, "HIIT à vélo", 5, 30, 90, null),
                new(3, "Vélo modéré", 1, 5, null, null)
            ], "/training/plan-3.webp", new Guid("81b43f30-5591-4c00-aac2-000000000004")),
        new("Pilates · Le contrôle au sol", TrainingGoal.Mobility, B, TrainingPlace.Home, 2, false,
            "Pilates · Tapis · 2 séances par semaine",
            "Lundi — 2 tours de 8 ponts et 6 glissements du talon par côté. Jeudi — 2 tours de 6 extensions opposées à quatre pattes par côté et 8 ouvertures de genou par côté. Semaine 2 — Ajoute une répétition par mouvement. Exemple à valider.",
            [
                new(0, "Pilates", 2, 5, 60, "2 tours de 8 ponts et 6 glissements du talon par côté"),
                new(3, "Pilates", 2, 6, 60, "2 tours de 6 extensions opposées à quatre pattes par côté et 8 ouvertures de genou par côté")
            ], "/training/move-46.webp", new Guid("81b43f30-5591-4c00-aac2-000000000005")),
        new("Mobilité · Des chevilles aux épaules", TrainingGoal.Mobility, B, TrainingPlace.Home, 2, false,
            "Mobilité · Mur et tapis · 2 séances par semaine",
            "Lundi — 2 tours de 8 avancées du genou vers le mur et 6 cercles de hanche par côté. Jeudi — 2 tours de 6 rotations thoraciques par côté et 8 glissements des bras au mur. Semaine 2 — Marque une pause de 2 s en fin de mouvement. Exemple à valider.",
            [
                new(0, "Mobilité des chevilles et des hanches", 2, 5, 30, "2 tours de 8 avancées du genou vers le mur et 6 cercles de hanche par côté"),
                new(3, "Mobilité thoracique", 2, 5, 30, "2 tours de 6 rotations thoraciques par côté et 8 glissements des bras au mur")
            ], "/training/plan-4.webp", new Guid("81b43f30-5591-4c00-aac2-000000000006")),
        new("Étirements · Dénouer la journée", TrainingGoal.Mobility, B, TrainingPlace.Home, 2, false,
            "Étirements · Chaise stable · 2 séances par semaine",
            "Lundi — 2 passages de 20 s par côté pour les mollets, les cuisses et les fessiers. Jeudi — 2 passages de 20 s par côté pour les pectoraux, les épaules et les avant-bras. Semaine 2 — Passe à 25 s sans forcer. Exemple à valider.",
            [
                new(0, "Étirements", 2, 3, 30, "2 passages de 20 s par côté pour les mollets, les cuisses et les fessiers"),
                new(3, "Étirements", 2, 3, 30, "2 passages de 20 s par côté pour les pectoraux, les épaules et les avant-bras")
            ], "/training/move-44.webp", new Guid("81b43f30-5591-4c00-aac2-000000000007")),
        new("Circuit · Trois postes à la maison", TrainingGoal.Start, B, TrainingPlace.Home, 2, false,
            "Entraînement en circuit · Chaise et mur · 2 séances par semaine",
            "Lundi — 3 tours de marche rapide, squats et pompes au mur, 30 s par poste et 15 s de transition. Jeudi — 3 tours de pas latéraux, ponts et planche au mur au même rythme. Semaine 2 — Ajoute 5 s par poste à A. Exemple à valider.",
            [
                new(0, "Circuit sans matériel", 3, 120, 60, "3 tours de marche rapide, squats et pompes au mur, 30 s par poste et 15 s de transition"),
                new(3, "Circuit sans matériel", 3, 120, 60, "3 tours de pas latéraux, ponts et planche au mur au même rythme")
            ], "/training/move-0.webp", new Guid("81b43f30-5591-4c00-aac2-000000000008")),
        new("Fonctionnel · Du quotidien au mouvement", TrainingGoal.Strength, B, TrainingPlace.Home, 2, false,
            "Entraînement fonctionnel · Sac léger · 2 séances par semaine",
            "Lundi — 2 tours de 8 squats et 40 s de marche avec le sac en changeant de main à mi-parcours. Jeudi — 2 tours de 6 fentes avant par jambe et 40 s de marche avec le sac. Semaine 2 — Ajoute 10 s au transport du sac. Exemple à valider.",
            [
                new(0, "Squat au poids du corps", 2, 8, 60, "2 tours de 8 squats et 40 s de marche avec le sac en changeant de main à mi-parcours"),
                new(0, "Transport fonctionnel", 2, 40, 60, null),
                new(3, "Fentes avant", 2, 12, 60, "2 tours de 6 fentes avant par jambe et 40 s de marche avec le sac"),
                new(3, "Transport fonctionnel", 2, 40, 60, null)
            ], "/training/move-33.webp", new Guid("81b43f30-5591-4c00-aac2-000000000009")),
        new("Poids du corps · Force sans matériel", TrainingGoal.Strength, B, TrainingPlace.Home, 2, false,
            "Poids du corps · Sans matériel · 2 séances par semaine",
            "Lundi — 2 tours de 10 squats, 6 pompes sur genoux et 15 s de planche. Jeudi — 2 tours de 6 fentes arrière par côté, 10 ponts et 15 s de planche latérale par côté. Semaine 2 — Ajoute 5 s à chaque planche. Exemple à valider.",
            [
                new(0, "Squat au poids du corps", 2, 10, 60, "2 tours de 10 squats, 6 pompes sur genoux et 15 s de planche"),
                new(0, "Pompes sur les genoux", 2, 6, 60, null),
                new(0, "Planche", 2, 15, 60, null),
                new(3, "Fentes arrière", 2, 12, 60, "2 tours de 6 fentes arrière par côté, 10 ponts et 15 s de planche latérale par côté"),
                new(3, "Pont fessier", 2, 10, 60, null),
                new(3, "Planche latérale", 2, 15, 60, null)
            ], "/training/move-12.webp", new Guid("81b43f30-5591-4c00-aac2-000000000010")),
        new("Faible impact · Bouge sans sauter", TrainingGoal.Start, B, TrainingPlace.Home, 2, false,
            "Faible impact · Chaise stable · 2 séances par semaine",
            "Lundi — 4 × 1 min de marche assise et 1 min de pas latéraux debout. Jeudi — 4 × 1 min de talons devant et 1 min de marche sur place sans saut. Semaine 2 — Ajoute un cycle à B. Exemple à valider.",
            [
                new(0, "Marche à faible impact", 4, 2, 30, "4 × 1 min de marche assise et 1 min de pas latéraux debout"),
                new(3, "Marche à faible impact", 4, 2, 30, "4 × 1 min de talons devant et 1 min de marche sur place sans saut")
            ], "/training/plan-0.webp", new Guid("81b43f30-5591-4c00-aac2-000000000011")),
        new("Marche · Le tour du parc", TrainingGoal.Start, B, TrainingPlace.Outdoor, 2, false,
            "Marche · Parc · 2 séances par semaine",
            "Lundi — 15 min sur terrain plat à ton rythme. Jeudi — 4 × 2 min de marche vive et 2 min tranquilles. Semaine 2 — Ajoute 3 min à la promenade A. Exemple à valider.",
            [
                new(0, "Marche (5 km/h)", 1, 15, null, "15 min sur terrain plat à ton rythme"),
                new(3, "Marche (5 km/h)", 4, 2, 120, "4 × 2 min de marche vive et 2 min tranquilles")
            ], "/training/move-33.webp", new Guid("81b43f30-5591-4c00-aac2-000000000012")),
        new("Course · Mes premiers intervalles", TrainingGoal.Cardio, B, TrainingPlace.Outdoor, 2, false,
            "Course · Parcours plat · 2 séances par semaine",
            "Lundi — 6 × 1 min de jogging et 2 min de marche. Jeudi — 5 × 90 s de jogging et 2 min de marche. Semaine 2 — Remplace 15 s de marche par du jogging à chaque cycle de A. Exemple à valider.",
            [
                new(0, "Course et marche", 6, 60, 120, "6 × 1 min de jogging et 2 min de marche"),
                new(3, "Course et marche", 5, 90, 120, "5 × 90 s de jogging et 2 min de marche")
            ], "/training/move-34.webp", new Guid("81b43f30-5591-4c00-aac2-000000000013")),
        new("Vélo · Cadence sur le plat", TrainingGoal.Cardio, B, TrainingPlace.Outdoor, 2, false,
            "Vélo · Piste cyclable · 2 séances par semaine",
            "Lundi — 20 min à cadence régulière sur le plat. Jeudi — 5 × 1 min de pédalage plus rapide et 3 min souples. Semaine 2 — Allonge A de 5 min à la même allure. Exemple à valider.",
            [
                new(0, "Vélo modéré", 1, 20, null, "20 min à cadence régulière sur le plat"),
                new(3, "Vélo modéré", 5, 1, 180, "5 × 1 min de pédalage plus rapide et 3 min souples")
            ], "/training/move-36.webp", new Guid("81b43f30-5591-4c00-aac2-000000000014")),
        new("Natation · Du dos au crawl", TrainingGoal.Cardio, I, TrainingPlace.Gym, 2, false,
            "Natation · Piscine surveillée de 25 m · nageur autonome · 2 séances par semaine",
            "Lundi — 6 longueurs faciles de 25 m en nage libre. Ajuste la durée au chrono. Jeudi — 4 séries de 50 m en alternant dos et crawl. Ajuste la durée au chrono. Semaine 2 — Ajoute une longueur facile à A. Exemple à valider.",
            [
                new(0, "Natation", 6, 1, 30, "6 longueurs faciles de 25 m en nage libre. Ajuste la durée au chrono."),
                new(3, "Natation", 4, 2, 45, "4 séries de 50 m en alternant dos et crawl. Ajuste la durée au chrono.")
            ], "/training/move-41.webp", new Guid("81b43f30-5591-4c00-aac2-000000000015")),
        new("Soccer · Le ballon au pied", TrainingGoal.Cardio, B, TrainingPlace.Outdoor, 2, false,
            "Soccer · Ballon et quatre cônes · 2 séances par semaine",
            "Lundi — 5 × 1 min de slalom et 1 min de marche avec ballon. Jeudi — 4 séries de 10 passes par pied contre un mur et 30 s de récupération. Semaine 2 — Ajoute un changement de direction à chaque slalom. Exemple à valider.",
            [
                new(0, "Soccer · Conduite de balle", 5, 60, 60, "5 × 1 min de slalom et 1 min de marche avec ballon"),
                new(3, "Soccer · Passes au mur", 4, 20, 30, "4 séries de 10 passes par pied contre un mur et 30 s de récupération")
            ], "/training/plan-2.webp", new Guid("81b43f30-5591-4c00-aac2-000000000016")),
        new("Randonnée · Premier dénivelé", TrainingGoal.Cardio, B, TrainingPlace.Outdoor, 2, false,
            "Randonnée · Sentier balisé · 2 séances par semaine",
            "Lundi — 25 min sur sentier plat en gardant un pas régulier. Jeudi — 3 × 3 min de montée douce et 4 min de retour tranquille. Semaine 2 — Ajoute 5 min sur terrain plat à A. Exemple à valider.",
            [
                new(0, "Randonnée", 1, 25, null, "25 min sur sentier plat en gardant un pas régulier"),
                new(3, "Randonnée", 3, 3, 240, "3 × 3 min de montée douce et 4 min de retour tranquille")
            ], "/training/move-42.webp", new Guid("81b43f30-5591-4c00-aac2-000000000017")),
        new("Danse · Le rythme dans les pieds", TrainingGoal.Cardio, B, TrainingPlace.Home, 2, false,
            "Danse · Musique au choix · 2 séances par semaine",
            "Lundi — 3 × 3 min de pas latéraux et pas croisés, pause de 1 min. Jeudi — 4 × 2 min de cha-cha et marche en rythme, pause de 1 min. Semaine 2 — Ajoute les mouvements des bras à A. Exemple à valider.",
            [
                new(0, "Danse en rythme", 3, 3, 60, "3 × 3 min de pas latéraux et pas croisés, pause de 1 min"),
                new(3, "Danse en rythme", 4, 2, 60, "4 × 2 min de cha-cha et marche en rythme, pause de 1 min")
            ], "/training/plan-0.webp", new Guid("81b43f30-5591-4c00-aac2-000000000018")),
        new("Boxe · Garde et déplacements", TrainingGoal.Cardio, B, TrainingPlace.Home, 2, false,
            "Boxe · Sans contact · 2 séances par semaine",
            "Lundi — 4 × 1 min de directs dans le vide, retour en garde, repos de 1 min. Jeudi — 4 × 90 s de déplacements et doubles directs, repos de 1 min. Semaine 2 — Ajoute 15 s au premier et au dernier round de A. Exemple à valider.",
            [
                new(0, "Boxe sans contact", 4, 60, 60, "4 × 1 min de directs dans le vide, retour en garde, repos de 1 min"),
                new(3, "Boxe sans contact", 4, 90, 60, "4 × 90 s de déplacements et doubles directs, repos de 1 min")
            ], "/training/plan-5.webp", new Guid("81b43f30-5591-4c00-aac2-000000000019")),
    ];

    /// <summary>Example programs (only with Templates:SeedExamples, like the meal plan templates). Added once, by name.</summary>
    public static async Task<int> SeedProgramsAsync(AppDbContext db)
    {
        var existing = await db.WorkoutTemplates.Select(t => new { t.Id, t.Plan!.Name }).ToListAsync();
        var ids = await db.Exercises.ToDictionaryAsync(e => e.NormalizedName, e => e.Id);
        var order = await db.WorkoutTemplates.CountAsync();
        var added = 0;
        foreach (var p in Programs)
        {
            if (existing.Any(t => t.Name == p.Name || t.Id == p.SeedId)) continue;
            var plan = new WorkoutPlan { Id = p.SeedId ?? Guid.NewGuid(), ProfileId = null, Name = p.Name };
            var pos = 0;
            foreach (var r in p.Rows)
            {
                if (!ids.TryGetValue(TextNormalizer.Normalize(r.Exercise), out var exId)) continue;
                plan.Items.Add(new WorkoutPlanItem { DayIndex = r.Day, Position = pos++, ExerciseId = exId, Sets = r.Sets, Amount = r.Amount, RestSeconds = r.Rest, Note = r.Note });
            }
            if (p.SeedId != null && plan.Items.Count != p.Rows.Length) continue;
            db.WorkoutPlans.Add(plan);
            db.WorkoutTemplates.Add(new WorkoutTemplate
            {
                Id = plan.Id, Plan = plan, Goal = p.Goal, Level = p.Level, Place = p.Place, Weeks = p.Weeks, IsFree = p.Free,
                ImageUrl = p.Cover, Summary = p.Summary, Description = p.Description, IsPublished = true, SortOrder = order++,
            });
            added++;
        }
        if (added > 0) await db.SaveChangesAsync();
        return added;
    }
}
