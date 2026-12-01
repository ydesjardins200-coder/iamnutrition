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
    private sealed record Prog(string Name, TrainingGoal Goal, TrainingLevel Level, TrainingPlace Place, int Weeks, bool Free, string Summary, string Description, Row[] Rows);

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
    ];

    /// <summary>Example programs (only with Templates:SeedExamples, like the meal plan templates). Added once, by name.</summary>
    public static async Task<int> SeedProgramsAsync(AppDbContext db)
    {
        var existing = (await db.WorkoutTemplates.Select(t => t.Plan!.Name).ToListAsync()).ToHashSet();
        var ids = await db.Exercises.ToDictionaryAsync(e => e.NormalizedName, e => e.Id);
        var order = await db.WorkoutTemplates.CountAsync();
        var added = 0;
        foreach (var p in Programs)
        {
            if (existing.Contains(p.Name)) continue;
            var plan = new WorkoutPlan { ProfileId = null, Name = p.Name };
            var pos = 0;
            foreach (var r in p.Rows)
            {
                if (!ids.TryGetValue(TextNormalizer.Normalize(r.Exercise), out var exId)) continue;
                plan.Items.Add(new WorkoutPlanItem { DayIndex = r.Day, Position = pos++, ExerciseId = exId, Sets = r.Sets, Amount = r.Amount, RestSeconds = r.Rest, Note = r.Note });
            }
            db.WorkoutPlans.Add(plan);
            db.WorkoutTemplates.Add(new WorkoutTemplate
            {
                Id = plan.Id, Plan = plan, Goal = p.Goal, Level = p.Level, Place = p.Place, Weeks = p.Weeks, IsFree = p.Free,
                Summary = p.Summary, Description = p.Description, IsPublished = true, SortOrder = order++,
            });
            added++;
        }
        if (added > 0) await db.SaveChangesAsync();
        return added;
    }
}
